package io.github.skavos.lernen.study

import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.CardState

/** An answer together with the state the card had when it was shown. */
data class Answer(val deck: Long, val ref: CardRef, val act: Act, val millis: Long, val repsBefore: Int)

enum class Receipt {
    /** Read back from AnkiDroid: the card has exactly one more review, or sleeps as asked. */
    SAVED,

    /** The card was changed somewhere else in the meantime. Nothing was written. */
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
        val now = anki.state(answer.ref)
        if (now.reps != answer.repsBefore || now.isBuried || now.isSuspended) return Receipt.ALREADY_ANSWERED
        if (anki.selectedDeck() != answer.deck) anki.selectDeck(answer.deck)
        submit(answer)
        if (arrived(answer)) return Receipt.SAVED

        // Anki only insists on its order while a queue is built. Changing the deck drops the queue.
        dropQueue(answer.deck)
        if (arrived(answer)) return Receipt.SAVED
        submit(answer)
        return if (arrived(answer)) Receipt.SAVED else Receipt.REFUSED
    }

    private fun submit(answer: Answer) = anki.submit(answer.ref, answer.act, answer.millis)

    private fun arrived(answer: Answer): Boolean {
        val now: CardState = anki.state(answer.ref)
        return when (answer.act) {
            Act.TOMORROW -> now.isBuried
            Act.NEVER -> now.isSuspended
            else -> now.reps == answer.repsBefore + 1
        }
    }

    private fun dropQueue(deck: Long) {
        val other = anki.decks().firstOrNull { it.id != deck } ?: return
        anki.selectDeck(other.id)
        anki.selectDeck(deck)
    }
}
