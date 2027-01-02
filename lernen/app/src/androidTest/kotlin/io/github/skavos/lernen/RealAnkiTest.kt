package io.github.skavos.lernen

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Act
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
        val session = StudySession(anki, journal, listOf("Psychologie", "Mathe", "Medien").map { decks.getValue(it).id })
        session.start()
        var undone = 0
        var steps = 0
        while (steps++ < 150) {
            val card = session.card ?: break
            // Not "again" for ever: otherwise learning steps never end.
            val act = listOf(Act.AGAIN, Act.HARD, Act.GOOD, Act.GOOD, Act.GOOD, Act.EASY)[random.nextInt(6)]
            val millis = 1000L + random.nextInt(20_000)
            if (random.nextInt(4) == 0 && undone < 15) {
                // A slip: wrong answer, taken back, then the right one.
                session.answer(card.ref, Act.EASY, 500)
                if (session.canUndo) {
                    session.lookAhead()
                    assertTrue(session.undo())
                    assertEquals(card.ref, session.card?.ref)
                    undone++
                } else {
                    log.put(entry(card.deck, card.ref.noteId, card.ref.ord, Act.EASY, 500, card.state.reps))
                    continue
                }
            }
            val receipt = session.answer(card.ref, act, millis)
            assertTrue("$receipt", receipt == null || receipt == Receipt.SAVED)
            session.lookAhead()
            val late = session.settle()
            assertTrue("$late", late == null || late == Receipt.SAVED)
            assertEquals(card.state.reps + 1, anki.state(card.ref).reps)
            log.put(entry(card.deck, card.ref.noteId, card.ref.ord, act, millis, card.state.reps))
        }
        assertEquals("nothing left anywhere", null, session.card)
        assertEquals(0, anki.decks().sumOf { it.total })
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
        anki.submit(third.ref, Act.GOOD, 1000)
        assertEquals("AnkiDroid now accepts this, the trap is gone", before.reps, anki.state(third.ref).reps)
        anki.queue(1)
        assertEquals(Receipt.SAVED, AnswerDesk(anki).hand(Answer(deck, third.ref, Act.GOOD, 1000, before.reps)))
        assertEquals(before.reps + 1, anki.state(third.ref).reps)
        assertEquals(Receipt.ALREADY_ANSWERED, AnswerDesk(anki).hand(Answer(deck, third.ref, Act.GOOD, 1000, before.reps)))
        assertEquals(before.reps + 1, anki.state(third.ref).reps)
    }

    @Test
    fun killedProcessLosesNothing() {
        val deck = decks.getValue("Medien").id
        val first = StudySession(anki, journal, listOf(deck)).apply { start() }
        val card = first.card!!
        first.answer(card.ref, Act.GOOD, 1234)
        assertEquals("still waiting", card.state.reps, anki.state(card.ref).reps)
        // A new session object stands for a restarted app: only the journal survives.
        val second = StudySession(anki, StoredJournal(context), listOf(deck))
        assertEquals(Receipt.SAVED, second.start())
        assertEquals(card.state.reps + 1, anki.state(card.ref).reps)
        assertEquals(null, StoredJournal(context).open)
    }

    @Test
    fun laterNeverAndEditing() {
        val deck = decks.getValue("Psychologie").id
        val session = StudySession(anki, journal, listOf(deck)).apply { start() }
        for ((act, check) in listOf(Act.TOMORROW to "is:buried", Act.NEVER to "is:suspended")) {
            val before = anki.find(check).size
            val card = session.card!!
            session.answer(card.ref, act, 0)
            assertEquals("still waiting", before, anki.find(check).size)
            assertEquals(Receipt.SAVED, session.settle())
            assertEquals(before + 1, anki.find(check).size)
            assertEquals(card.state.reps, anki.state(card.ref).reps)
        }
        val card = session.card!!
        val fields = anki.fields(card.ref.noteId)
        anki.saveFields(card.ref.noteId, fields.mapIndexed { i, f -> if (i == 0) f.value + " geändert" else f.value })
        assertEquals(fields.map { it.value }.mapIndexed { i, v -> if (i == 0) "$v geändert" else v }, anki.fields(card.ref.noteId).map { it.value })
        session.reread()
        assertTrue("geändert" in session.card!!.content.question)
        assertEquals(card.state, anki.state(card.ref))
    }

    /** A look from outside must not move AnkiDroid to another deck. */
    @Test
    fun peekLeavesTheDeckAlone() {
        val (a, b) = listOf("Psychologie", "Mathe").map { decks.getValue(it).id }
        anki.selectDeck(a)
        val first = anki.queue(1).first().ref
        assertTrue(anki.peek(b) != null)
        assertEquals(a, anki.selectedDeck())
        assertEquals(first, anki.queue(1).first().ref)
    }

    private fun entry(deck: Long, note: Long, ord: Int, act: Act, millis: Long, reps: Int) = JSONObject()
        .put("deck", deck).put("note", note).put("ord", ord).put("ease", act.code).put("millis", millis).put("reps", reps).put("at", System.currentTimeMillis())
}
