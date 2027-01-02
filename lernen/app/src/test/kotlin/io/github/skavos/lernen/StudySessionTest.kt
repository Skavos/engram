package io.github.skavos.lernen

import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.study.Receipt
import io.github.skavos.lernen.study.StudySession
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class StudySessionTest {
    private val journal = MemoryJournal()

    /** Answers the card that is shown, as the screen does. */
    private fun StudySession.answer(act: Act, millis: Long) = card?.let { answer(it.ref, act, millis) }

    private fun session(anki: FakeAnki) = StudySession(anki, journal, listOf(1, 2, 3)).apply { start() }

    @Test
    fun `an answer waits, the next card is already there`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        s.answer(Act.GOOD, 1000)
        assertEquals(101L, s.card?.ref?.noteId)
        assertTrue(anki.answers.isEmpty())
        assertEquals(Receipt.SAVED, s.settle())
        assertEquals(listOf(100L), anki.answers.map { it.first.noteId })
        assertEquals("the shown card stays", 101L, s.card?.ref?.noteId)
    }

    @Test
    fun `undo brings the same card back and nothing was written`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        s.answer(Act.EASY, 1000)
        assertTrue(s.undo())
        assertEquals(100L, s.card?.ref?.noteId)
        assertNull(journal.open)
        s.answer(Act.AGAIN, 1000)
        s.settle()
        assertEquals(listOf(Act.AGAIN), anki.answers.map { it.second })
        assertFalse(s.undo())
    }

    @Test
    fun `quick answers arrive in order, none twice`() {
        val anki = FakeAnki(5)
        val s = session(anki)
        repeat(5) { s.answer(Act.GOOD, 100) }
        assertNull(s.card)
        assertEquals((100L..104L).toList(), anki.answers.map { it.first.noteId })
    }

    @Test
    fun `the last card is handed over at once and may come back`() {
        val anki = FakeAnki(1)
        val s = session(anki)
        assertEquals(Receipt.SAVED, s.answer(Act.AGAIN, 100))
        assertNotNull(s.card)
        assertEquals(1, s.card?.state?.reps)
        s.answer(Act.GOOD, 100)
        assertNull(s.card)
    }

    @Test
    fun `a swallowed answer is noticed and repeated`() {
        val anki = FakeAnki(3).apply { swallow = 1 }
        val s = session(anki)
        s.answer(Act.GOOD, 100)
        assertEquals(Receipt.SAVED, s.settle())
        assertEquals(1, anki.answers.size)
    }

    @Test
    fun `an answer refused twice brings its card back`() {
        val anki = FakeAnki(3).apply { swallow = 2 }
        val s = session(anki)
        s.answer(Act.GOOD, 100)
        assertEquals(Receipt.REFUSED, s.settle())
        assertEquals(100L, s.card?.ref?.noteId)
        assertTrue(anki.answers.isEmpty())
    }

    @Test
    fun `a refused answer does not swallow the one after it`() {
        val anki = FakeAnki(3).apply { swallow = 2 }
        val s = session(anki)
        s.answer(Act.GOOD, 100)
        assertEquals(Receipt.REFUSED, s.answer(Act.EASY, 100))
        assertEquals(100L, s.card?.ref?.noteId)
        assertNull("the second answer belongs to a card that is no longer shown", journal.open)
    }

    @Test
    fun `a killed process hands its answer over on the next start`() {
        val anki = FakeAnki(3)
        session(anki).answer(Act.HARD, 100)
        val again = StudySession(anki, journal, listOf(1, 2, 3))
        assertEquals(Receipt.SAVED, again.start())
        assertEquals(listOf(Act.HARD), anki.answers.map { it.second })
        assertEquals(101L, again.card?.ref?.noteId)
    }

    @Test
    fun `the same card answered in AnkiDroid meanwhile counts once`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        val ref = s.card!!.ref
        s.answer(Act.GOOD, 100)
        anki.answeredElsewhere(ref, Act.AGAIN)
        assertEquals(Receipt.ALREADY_ANSWERED, s.settle())
        assertEquals(listOf(Act.AGAIN), anki.answers.map { it.second })
    }

    @Test
    fun `a tap meant for a card that is gone answers nothing`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        val seen = s.card!!.ref
        anki.answeredElsewhere(seen, Act.GOOD)
        s.refresh()
        assertNull(s.answer(seen, Act.AGAIN, 100))
        assertNull(journal.open)
        assertEquals(101L, s.card?.ref?.noteId)
    }

    @Test
    fun `after a visit to AnkiDroid the next open card is shown`() {
        val anki = FakeAnki(4, 2)
        val s = session(anki)
        anki.answeredElsewhere(s.card!!.ref, Act.GOOD)
        anki.selectDeck(2)
        s.refresh()
        assertEquals(1L, anki.selectedDeck())
        assertEquals(101L, s.card?.ref?.noteId)
    }

    @Test
    fun `one start leads through all decks, finished ones are skipped`() {
        val anki = FakeAnki(2, 0, 2)
        val s = session(anki)
        val seen = mutableListOf<Long>()
        while (s.card != null) { seen += s.card!!.ref.noteId; s.answer(Act.GOOD, 100) }
        assertEquals(listOf(100L, 101L, 300L, 301L), seen)
        s.settle()
        assertEquals(seen, anki.answers.map { it.first.noteId })
    }

    @Test
    fun `the deck put in front comes first, the others follow`() {
        val s = StudySession(FakeAnki(1, 1, 1), journal, listOf(3, 1, 2)).apply { start() }
        val seen = mutableListOf<Long>()
        while (s.card != null) { seen += s.card!!.deck; s.answer(Act.GOOD, 100) }
        assertEquals(listOf(3L, 1L, 2L), seen)
    }

    @Test
    fun `undo works across decks and after the very last card`() {
        val anki = FakeAnki(1, 1, reviews = true)
        val s = session(anki)
        s.answer(Act.GOOD, 100)
        assertEquals(2L, s.card?.deck)
        assertTrue(s.undo())
        assertEquals(1L, s.card?.deck)
        s.answer(Act.HARD, 100)
        s.answer(Act.GOOD, 100)
        assertNull(s.card)
        assertTrue(s.canUndo)
        assertTrue(s.undo())
        assertEquals(200L, s.card?.ref?.noteId)
        s.answer(Act.EASY, 100)
        assertEquals(Receipt.SAVED, s.settle())
        assertEquals(listOf(Act.HARD, Act.EASY), anki.answers.map { it.second })
    }

    @Test
    fun `the progress line moves with the answer, not when Anki has it`() {
        fun saved(reviews: Boolean, act: Act) = session(FakeAnki(2, reviews = reviews)).let { s ->
            assertEquals(0, s.saved(1))
            s.answer(act, 100)
            val now = s.saved(1)
            s.undo()
            assertEquals(0, s.saved(1))
            now
        }
        // A new card needs two answers, so the first one is half of it, whichever it is.
        assertEquals(1, saved(reviews = false, Act.GOOD))
        assertEquals(1, saved(reviews = false, Act.AGAIN))
        assertEquals(2, saved(reviews = false, Act.TOMORROW))
        assertEquals(1, saved(reviews = true, Act.GOOD))
        assertEquals(0, saved(reviews = true, Act.AGAIN))
    }

    @Test
    fun `a failed last card of a deck comes back before the next deck`() {
        val s = session(FakeAnki(1, 1, reviews = true))
        s.answer(Act.AGAIN, 100)
        assertEquals(1L, s.card?.deck)
        assertEquals(1, s.card?.state?.reps)
    }

    @Test
    fun `a deck deleted meanwhile is skipped`() {
        val anki = FakeAnki(2, 2, 2)
        val s = session(anki)
        anki.decks.remove(2)
        val seen = mutableListOf<Long>()
        while (s.card != null) { seen += s.card!!.ref.noteId; s.answer(Act.GOOD, 100) }
        assertEquals(listOf(100L, 101L, 300L, 301L), seen)
    }

    @Test
    fun `not today and never can be taken back like an answer`() {
        for (act in listOf(Act.TOMORROW, Act.NEVER)) {
            val anki = FakeAnki(2)
            val s = session(anki)
            s.answer(act, 0)
            assertEquals(101L, s.card?.ref?.noteId)
            assertTrue(anki.answers.isEmpty())
            assertTrue(s.undo())
            s.answer(act, 0)
            assertEquals(Receipt.SAVED, s.settle())
            assertEquals(listOf(act), anki.answers.map { it.second })
            assertEquals(0, anki.state(anki.answers[0].first).reps)
        }
    }

    @Test
    fun `thousands of random steps lose and double nothing`() {
        repeat(300) { seed ->
            val random = Random(seed)
            val anki = FakeAnki(5, 1, 4, reviews = seed % 2 == 0)
            val store = MemoryJournal()
            var s = StudySession(anki, store, listOf(1, 2, 3)).apply { start() }
            val meant = mutableListOf<Long>()
            repeat(80) {
                when (random.nextInt(8)) {
                    0 -> if (s.undo()) meant.removeAt(meant.lastIndex)
                    1 -> s.settle()
                    2 -> { s.settle(); s.refresh() }
                    3 -> s = StudySession(anki, store, listOf(1, 2, 3)).apply { start() }
                    else -> s.card?.let {
                        meant += it.ref.noteId
                        s.answer(if (random.nextInt(3) == 0) Act.AGAIN else Act.entries[1 + random.nextInt(5)], 100)
                        if (random.nextBoolean()) s.lookAhead()
                    }
                }
            }
            s.settle()
            assertEquals("seed $seed", meant, anki.answers.map { it.first.noteId })
            if (s.card == null) assertEquals("seed $seed", 0, anki.decks().sumOf { it.total })
        }
    }
}
