package io.github.skavos.lernen

import io.github.skavos.lernen.FakeAnki.Companion.DECK
import io.github.skavos.lernen.FakeAnki.Companion.OTHER
import io.github.skavos.lernen.anki.Rating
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
    private fun StudySession.answer(rating: Rating, millis: Long) = card?.let { answer(it.ref, rating, millis) }

    private fun session(anki: FakeAnki) = StudySession(anki, journal, DECK).apply { start() }

    @Test
    fun `an answer waits, the next card is already there`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        s.answer(Rating.GOOD, 1000)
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
        s.answer(Rating.EASY, 1000)
        assertTrue(s.undo())
        assertEquals(100L, s.card?.ref?.noteId)
        assertNull(journal.open)
        s.answer(Rating.AGAIN, 1000)
        s.settle()
        assertEquals(listOf(Rating.AGAIN), anki.answers.map { it.second })
        assertFalse(s.undo())
    }

    @Test
    fun `quick answers arrive in order, none twice`() {
        val anki = FakeAnki(5)
        val s = session(anki)
        repeat(5) { s.answer(Rating.GOOD, 100) }
        assertNull(s.card)
        assertEquals((100L..104L).toList(), anki.answers.map { it.first.noteId })
    }

    @Test
    fun `the last card is handed over at once and may come back`() {
        val anki = FakeAnki(1)
        val s = session(anki)
        assertEquals(Receipt.SAVED, s.answer(Rating.AGAIN, 100))
        assertNotNull(s.card)
        assertEquals(1, s.card?.state?.reps)
        s.answer(Rating.GOOD, 100)
        assertNull(s.card)
    }

    @Test
    fun `a swallowed answer is noticed and repeated`() {
        val anki = FakeAnki(3).apply { swallow = 1 }
        val s = session(anki)
        s.answer(Rating.GOOD, 100)
        assertEquals(Receipt.SAVED, s.settle())
        assertEquals(1, anki.answers.size)
    }

    @Test
    fun `an answer refused twice brings its card back`() {
        val anki = FakeAnki(3).apply { swallow = 2 }
        val s = session(anki)
        s.answer(Rating.GOOD, 100)
        assertEquals(Receipt.REFUSED, s.settle())
        assertEquals(100L, s.card?.ref?.noteId)
        assertTrue(anki.answers.isEmpty())
    }

    @Test
    fun `a refused answer does not swallow the one after it`() {
        val anki = FakeAnki(3).apply { swallow = 2 }
        val s = session(anki)
        s.answer(Rating.GOOD, 100)
        assertEquals(Receipt.REFUSED, s.answer(Rating.EASY, 100))
        assertEquals(100L, s.card?.ref?.noteId)
        assertNull("the second answer belongs to a card that is no longer shown", journal.open)
    }

    @Test
    fun `a killed process hands its answer over on the next start`() {
        val anki = FakeAnki(3)
        session(anki).answer(Rating.HARD, 100)
        val again = StudySession(anki, journal, DECK)
        assertEquals(Receipt.SAVED, again.start())
        assertEquals(listOf(Rating.HARD), anki.answers.map { it.second })
        assertEquals(101L, again.card?.ref?.noteId)
    }

    @Test
    fun `the same card answered in AnkiDroid meanwhile counts once`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        val ref = s.card!!.ref
        s.answer(Rating.GOOD, 100)
        anki.answeredElsewhere(ref, Rating.AGAIN)
        assertEquals(Receipt.ALREADY_ANSWERED, s.settle())
        assertEquals(listOf(Rating.AGAIN), anki.answers.map { it.second })
    }

    @Test
    fun `a tap meant for a card that is gone answers nothing`() {
        val anki = FakeAnki(3)
        val s = session(anki)
        val seen = s.card!!.ref
        anki.answeredElsewhere(seen, Rating.GOOD)
        s.refresh()
        assertNull(s.answer(seen, Rating.AGAIN, 100))
        assertNull(journal.open)
        assertEquals(101L, s.card?.ref?.noteId)
    }

    @Test
    fun `after a visit to AnkiDroid the next open card is shown`() {
        val anki = FakeAnki(4)
        val s = session(anki)
        anki.answeredElsewhere(s.card!!.ref, Rating.GOOD)
        anki.selectDeck(OTHER)
        s.refresh()
        assertEquals(DECK, anki.selectedDeck())
        assertEquals(101L, s.card?.ref?.noteId)
    }

    @Test
    fun `thousands of random steps lose and double nothing`() {
        repeat(300) { seed ->
            val random = Random(seed)
            val anki = FakeAnki(12)
            val store = MemoryJournal()
            var s = StudySession(anki, store, DECK).apply { start() }
            val meant = mutableListOf<Long>()
            repeat(80) {
                when (random.nextInt(8)) {
                    0 -> if (s.undo()) meant.removeAt(meant.lastIndex)
                    1 -> s.settle()
                    2 -> { s.settle(); s.refresh() }
                    3 -> s = StudySession(anki, store, DECK).apply { start() }
                    else -> s.card?.let {
                        meant += it.ref.noteId
                        s.answer(if (random.nextInt(3) == 0) Rating.AGAIN else Rating.GOOD, 100)
                    }
                }
            }
            s.settle()
            assertEquals("seed $seed", meant, anki.answers.map { it.first.noteId })
        }
    }
}
