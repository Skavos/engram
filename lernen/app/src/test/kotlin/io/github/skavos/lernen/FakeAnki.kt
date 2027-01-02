package io.github.skavos.lernen

import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.CardContent
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.CardState
import io.github.skavos.lernen.anki.Deck
import io.github.skavos.lernen.anki.QueuedCard
import io.github.skavos.lernen.anki.Rating
import io.github.skavos.lernen.study.Answer
import io.github.skavos.lernen.study.Journal

/**
 * Behaves like AnkiDroid 2.25.3 where it matters here: an answer to a card that is not the next
 * one is dropped without an error while the queue is built, and "again" puts a card back.
 */
class FakeAnki(count: Int) : Anki {
    class Card(val ref: CardRef, var reps: Int = 0, var learning: Boolean = false)

    val waiting = ArrayDeque(List(count) { Card(CardRef(100L + it, 0)) })
    val answers = mutableListOf<Pair<CardRef, Rating>>()
    private val all = waiting.associateBy { it.ref }
    private var selected = DECK
    private var built = false

    /** Next submits that fail, as AnkiDroid does it: silently. */
    var swallow = 0

    override fun status() = AnkiStatus.Ready("test")
    override fun decks() = listOf(Deck(DECK, "A", waiting.size, 0, 0), Deck(OTHER, "B", 0, 0, 0))
    override fun selectedDeck() = selected
    override fun selectDeck(id: Long): Boolean {
        selected = id
        built = false
        return true
    }

    override fun queue(limit: Int): List<QueuedCard> {
        built = true
        return if (selected == DECK) waiting.take(limit).map { QueuedCard(it.ref, listOf("1", "2", "3", "4")) } else emptyList()
    }

    override fun content(ref: CardRef) = CardContent("Q${ref.noteId}", "A${ref.noteId}", "", emptyMap(), DECK)
    override fun state(ref: CardRef) = all.getValue(ref).let { CardState(it.reps, 0, if (it.learning) 1 else 0, 0, 0) }

    override fun submit(ref: CardRef, rating: Rating, millis: Long) {
        if (swallow > 0) {
            swallow--
            return
        }
        if (built && waiting.firstOrNull()?.ref != ref) return
        apply(ref, rating)
    }

    /** An answer given in AnkiDroid itself. */
    fun answeredElsewhere(ref: CardRef, rating: Rating) {
        built = false
        apply(ref, rating)
    }

    private fun apply(ref: CardRef, rating: Rating) {
        val card = all.getValue(ref)
        card.reps++
        card.learning = rating == Rating.AGAIN
        waiting.remove(card)
        if (card.learning) waiting.addLast(card)
        answers += ref to rating
    }

    companion object {
        const val DECK = 1L
        const val OTHER = 2L
    }
}

class MemoryJournal : Journal {
    override var open: Answer? = null
}
