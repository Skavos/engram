package io.github.skavos.lernen.study

import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.Rating

/** An answer together with the state the card had when it was shown. */
data class Answer(val deck: Long, val ref: CardRef, val rating: Rating, val millis: Long, val repsBefore: Int)

enum class Receipt {
    /** Read back from AnkiDroid: the card has exactly one more review. */
    SAVED,

    /** The card was answered somewhere else in the meantime. Nothing was written. */
    ALREADY_ANSWERED,

    /** AnkiDroid refused twice. Nothing was written, the card is still open. */
    REFUSED,
}

/**
 * Hands answers to AnkiDroid and proves that they arrived. AnkiDroid swallows errors of its engine
 * and reports success anyway (answerCard in CardContentProvider, 2.25.3), for example "not at top
 * of queue" when another deck is being studied. So every answer is read back.
 */
class AnswerDesk(private val anki: Anki) {
    fun hand(answer: Answer): Receipt {
        if (anki.state(answer.ref).reps != answer.repsBefore) return Receipt.ALREADY_ANSWERED
        anki.submit(answer.ref, answer.rating, answer.millis)
        if (arrived(answer)) return Receipt.SAVED

        // Anki only insists on its order while a queue is built. Changing the deck drops the queue.
        dropQueue(answer.deck)
        if (arrived(answer)) return Receipt.SAVED
        anki.submit(answer.ref, answer.rating, answer.millis)
        return if (arrived(answer)) Receipt.SAVED else Receipt.REFUSED
    }

    private fun arrived(answer: Answer) = anki.state(answer.ref).reps == answer.repsBefore + 1

    private fun dropQueue(deck: Long) {
        val other = anki.decks().firstOrNull { it.id != deck } ?: return
        anki.selectDeck(other.id)
        anki.selectDeck(deck)
    }
}
