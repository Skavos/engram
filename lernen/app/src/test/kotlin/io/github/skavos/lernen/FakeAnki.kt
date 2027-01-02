package io.github.skavos.lernen

import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.CardContent
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.CardState
import io.github.skavos.lernen.anki.Deck
import io.github.skavos.lernen.anki.Field
import io.github.skavos.lernen.anki.QueuedCard
import io.github.skavos.lernen.study.Answer
import io.github.skavos.lernen.study.Journal

/**
 * Behaves like AnkiDroid 2.25.3 where it matters here: an answer to a card that is not the next
 * one is dropped without an error while the queue is built, and "again" puts a card back. Deck n
 * has the id n and holds as many cards as the n-th count says, with the notes n * 100 and up.
 */
class FakeAnki(vararg counts: Int, private val reviews: Boolean = false) : Anki {
    class Card(val ref: CardRef, var queue: Int, var reps: Int = 0)

    val decks = counts.withIndex().associateTo(mutableMapOf()) { (i, count) ->
        i + 1L to ArrayDeque(List(count) { Card(CardRef((i + 1) * 100L + it, 0), if (reviews) 2 else 0) })
    }
    private val all = decks.values.flatten().associateBy { it.ref }
    val answers = mutableListOf<Pair<CardRef, Act>>()
    private var selected = 1L
    private var built = false

    /** Next submits that fail, as AnkiDroid does it: silently. */
    var swallow = 0

    private val waiting get() = decks.getValue(selected)

    override fun status() = AnkiStatus.Ready("test")
    override fun decks() = decks.map { (id, cards) -> Deck(id, "Deck $id", cards.size, 0, 0) }
    override fun selectedDeck() = selected
    override fun selectDeck(id: Long): Boolean {
        if (id !in decks) return false
        selected = id
        built = false
        return true
    }

    override fun queue(limit: Int): List<QueuedCard> {
        built = true
        return waiting.take(limit).map { QueuedCard(it.ref, listOf("1", "2", "3", "4")) }
    }

    override fun peek(deck: Long): QueuedCard? {
        val before = selected
        selectDeck(deck)
        return queue(1).firstOrNull().also { selectDeck(before) }
    }

    override fun content(ref: CardRef) = CardContent("Q${ref.noteId}", "A${ref.noteId}", "", emptyMap(), ref.noteId / 100)
    override fun state(ref: CardRef) = all.getValue(ref).let { CardState(it.reps, 0, it.queue, 0, 0) }

    override fun submit(ref: CardRef, act: Act, millis: Long) {
        if (swallow > 0) {
            swallow--
            return
        }
        if (act.isRating && built && waiting.firstOrNull()?.ref != ref) return
        apply(ref, act)
    }

    /** An answer given in AnkiDroid itself. */
    fun answeredElsewhere(ref: CardRef, act: Act) {
        built = false
        apply(ref, act)
    }

    private fun apply(ref: CardRef, act: Act) {
        val card = all.getValue(ref)
        val deck = decks.getValue(ref.noteId / 100)
        deck.remove(card)
        card.queue = when (act) {
            Act.TOMORROW -> -3
            Act.NEVER -> -1
            Act.AGAIN -> 1
            else -> 2
        }
        if (act.isRating) card.reps++
        if (act == Act.AGAIN) deck.addLast(card)
        answers += ref to act
    }

    override fun find(search: String) = LongArray(0)
    override fun fields(noteId: Long) = emptyList<Field>()
    override fun saveFields(noteId: Long, values: List<String>) = Unit
}

class MemoryJournal : Journal {
    override var open: Answer? = null
}
