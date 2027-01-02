package io.github.skavos.lernen

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Rating
import io.github.skavos.lernen.study.Answer
import io.github.skavos.lernen.study.AnswerDesk
import io.github.skavos.lernen.study.Receipt
import io.github.skavos.lernen.study.StudySession
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import kotlin.random.Random

/**
 * Runs against a real AnkiDroid with the invented collection from tools/testsammlung.py. Writes a
 * log of every answer, which tools/vergleich.py replays in Anki's own library.
 */
@RunWith(AndroidJUnit4::class)
class RealAnkiTest {
    private val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
    private val anki = AnkiDroid(context)
    private val journal = StoredJournal(context)
    private val decks by lazy { anki.decks().associateBy { it.name } }

    @Before
    fun onlyInventedData() {
        assertTrue("AnkiDroid not ready: ${anki.status()}", anki.status() is AnkiStatus.Ready)
        // Safety catch: never answer cards in a collection that is not the invented one.
        assertTrue("This is not the test collection", "Psychologie::Gedächtnis" in decks && "Fertig" in decks && decks.size <= 8)
        journal.open = null
    }

    @Test
    fun answersLikeAnki() {
        val random = Random(7)
        val log = JSONArray()
        val started = System.nanoTime()
        for (name in listOf("Psychologie", "Mathe", "Medien")) {
            val deck = decks.getValue(name).id
            val session = StudySession(anki, journal, deck)
            session.start()
            var undone = 0
            repeat(45) {
                val card = session.card ?: return@repeat
                // Not "again" for ever: otherwise learning steps never end.
                val rating = listOf(Rating.AGAIN, Rating.HARD, Rating.GOOD, Rating.GOOD, Rating.GOOD, Rating.EASY)[random.nextInt(6)]
                val millis = 1000L + random.nextInt(20_000)
                if (random.nextInt(5) == 0 && undone < 6) {
                    // A slip: wrong answer, taken back, then the right one.
                    session.answer(card.ref, Rating.EASY, 500)
                    if (session.canUndo) {
                        assertTrue(session.undo())
                        assertEquals(card.ref, session.card?.ref)
                        undone++
                    } else {
                        log.put(entry(deck, card.ref.noteId, card.ref.ord, Rating.EASY, 500, card.state.reps))
                        return@repeat
                    }
                }
                val receipt = session.answer(card.ref, rating, millis)
                assertTrue("$receipt", receipt == null || receipt == Receipt.SAVED)
                val late = session.settle()
                assertTrue("$late", late == null || late == Receipt.SAVED)
                assertEquals(card.state.reps + 1, anki.state(card.ref).reps)
                log.put(entry(deck, card.ref.noteId, card.ref.ord, rating, millis, card.state.reps))
            }
        }
        val seconds = (System.nanoTime() - started) / 1e9
        File(context.getExternalFilesDir(null), "antworten.json").writeText(log.toString())
        println("LERNEN ${log.length()} answers in $seconds s")
        assertTrue(log.length() > 40)
    }

    /** The trap: AnkiDroid says "updated" although its engine refused. */
    @Test
    fun refusedAnswerIsNoticedAndRepeated() {
        val deck = decks.getValue("Psychologie").id
        anki.selectDeck(deck)
        val third = anki.queue(8).let { q -> q.first { it.ref != q[0].ref && !anki.state(it.ref).inLearningSteps && anki.state(it.ref).queue == anki.state(q[1].ref).queue && it != q[1] } }
        val before = anki.state(third.ref)
        anki.submit(third.ref, Rating.GOOD, 1000)
        assertEquals("AnkiDroid now accepts this, the trap is gone", before.reps, anki.state(third.ref).reps)
        anki.queue(1)
        assertEquals(Receipt.SAVED, AnswerDesk(anki).hand(Answer(deck, third.ref, Rating.GOOD, 1000, before.reps)))
        assertEquals(before.reps + 1, anki.state(third.ref).reps)
        assertEquals(Receipt.ALREADY_ANSWERED, AnswerDesk(anki).hand(Answer(deck, third.ref, Rating.GOOD, 1000, before.reps)))
        assertEquals(before.reps + 1, anki.state(third.ref).reps)
    }

    @Test
    fun killedProcessLosesNothing() {
        val deck = decks.getValue("Medien").id
        val first = StudySession(anki, journal, deck).apply { start() }
        val card = first.card!!
        first.answer(card.ref, Rating.GOOD, 1234)
        assertEquals("still waiting", card.state.reps, anki.state(card.ref).reps)
        // A new session object stands for a restarted app: only the journal survives.
        val second = StudySession(anki, StoredJournal(context), deck)
        assertEquals(Receipt.SAVED, second.start())
        assertEquals(card.state.reps + 1, anki.state(card.ref).reps)
        assertEquals(null, StoredJournal(context).open)
    }

    private fun entry(deck: Long, note: Long, ord: Int, rating: Rating, millis: Long, reps: Int) = JSONObject()
        .put("deck", deck).put("note", note).put("ord", ord).put("ease", rating.ease).put("millis", millis).put("reps", reps).put("at", System.currentTimeMillis())
}
