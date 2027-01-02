package io.github.skavos.lernen

import android.app.Application
import android.os.SystemClock
import androidx.compose.runtime.Immutable
import androidx.core.content.edit
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Deck
import io.github.skavos.lernen.anki.Field
import io.github.skavos.lernen.card.CardText
import io.github.skavos.lernen.study.Knowledge
import io.github.skavos.lernen.study.Pace
import io.github.skavos.lernen.study.Receipt
import io.github.skavos.lernen.study.ShownCard
import io.github.skavos.lernen.study.StudySession
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext

/** A deck of the top level. [tone] picks its colour and never changes. */
@Immutable
data class Subject(val id: Long, val name: String, val left: Int, val tone: Int, val effort: Int = left)

/** What the start page shows. [open] is in the order in which it will be studied. */
@Immutable
data class Today(
    val open: List<Subject>,
    val done: List<Subject>,
    val preview: String? = null,
    val minutes: Int? = null,
    /** Only known when nothing is left: reviews of tomorrow, and cards that wait for a longer step. */
    val tomorrow: Int = 0,
    val later: Int = 0,
) {
    val left get() = open.sumOf { it.left }
}

/** One subject's share of the progress line, in answers that are still needed. */
@Immutable
data class Share(val tone: Int, val start: Int, val left: Int)

@Immutable
data class Study(
    val subjects: Map<Long, Subject>,
    val shares: List<Share>,
    val card: ShownCard?,
    val ahead: ShownCard? = null,
    val revealed: Boolean = false,
    val typed: String? = null,
    val canUndo: Boolean = false,
    /** The card came back by "undo", so it moves the other way round. */
    val back: Boolean = false,
    val answered: Int = 0,
    val millis: Long = 0,
    val later: Int = 0,
    val refused: Boolean = false,
)

enum class Pictures { OPEN, ASK, LOCKED }

@Immutable
data class Screen(
    val status: AnkiStatus? = null,
    val today: Today? = null,
    val study: Study? = null,
    val knowledge: List<Knowledge>? = null,
    val pictures: Pictures = Pictures.OPEN,
    val editing: List<Field>? = null,
    /** AnkiDroid did not answer at all. Nothing is lost, the last answer waits on disk. */
    val silent: Boolean = false,
)

class LernenModel(app: Application, private val saved: SavedStateHandle) : AndroidViewModel(app) {
    private val lernen = app as LernenApp
    private val anki = lernen.anki
    private val desk = lernen.desk
    private var session: StudySession? = null
    private var shownAt = 0L
    private var lookingUp: Job? = null
    private val inUse = HashMap<Long, Boolean>()

    private val _screen = MutableStateFlow(Screen())
    val screen: StateFlow<Screen> = _screen

    /** Called whenever the app comes to the front: AnkiDroid may have been used meanwhile. */
    fun refresh() = onDesk {
        val status = anki.status()
        _screen.update { it.copy(status = status, pictures = lernen.media.state) }
        if (status !is AnkiStatus.Ready) return@onDesk
        val running = session
        val fresh = saved.get<Long>(LEFT)?.let { System.currentTimeMillis() - it < BREAK } ?: true
        if (running != null) {
            val before = running.card
            running.refresh()
            // After a long break, or with new cards on the last page, the day starts over.
            if (!fresh || before == null && running.card != null) end()
            else {
                publish(revealed = running.card == before && _screen.value.study?.revealed == true)
                count()
            }
        } else {
            StudySession(anki, lernen.journal, emptyList()).recover()
            val order = saved.get<LongArray>(ORDER)?.toList()
            if (order != null && fresh) begin(order) else showToday()
        }
        _screen.update { it.copy(silent = false) }
    }

    private fun showToday() {
        val front = saved.get<Long>(FRONT)
        val subjects = anki.decks().filter { it.isTop && (it.total > 0 || holdsCards(it)) }.map(::subject)
        val open = subjects.filter { it.left > 0 }.sortedBy { it.id != front }
        val today = Today(
            open = open,
            done = subjects.filter { it.left == 0 },
            preview = open.firstOrNull()?.let { first -> anki.peek(first.id) }?.let { CardText.preview(anki.content(it.ref).question) },
            minutes = lernen.pace.minutes(open.sumOf { it.effort }),
        )
        _screen.update { it.copy(today = today) }
        if (open.isEmpty()) _screen.update { it.copy(today = today.copy(tomorrow = anki.find(TOMORROW).size, later = anki.find(LATER).size)) }
    }

    /** An empty deck, such as Anki's own "Default", is not a finished subject. */
    private fun holdsCards(deck: Deck) = inUse.getOrPut(deck.id) { anki.find(Knowledge.deckSearch(deck.name)).isNotEmpty() }

    private fun subject(deck: Deck) = Subject(deck.id, deck.name, deck.total, lernen.toneOf(deck.id), deck.effort)

    /** Puts a subject in front. It will be studied first. */
    fun bringForward(subject: Subject) {
        saved[FRONT] = subject.id
        _screen.update { s -> s.copy(today = s.today?.let { t -> t.copy(open = t.open.sortedBy { it.id != subject.id }, preview = null) }) }
        onDesk { showToday() }
    }

    /** One start for everything: all open subjects, one after the other. */
    fun start() {
        val order = _screen.value.today?.open?.map { it.id }.orEmpty()
        if (order.isNotEmpty()) onDesk { begin(order) }
    }

    private fun begin(order: List<Long>) {
        saved[ORDER] = order.toLongArray()
        val running = StudySession(anki, lernen.journal, order).also { it.start() }
        session = running
        val subjects = anki.decks().associateBy { it.id }.let { all -> order.mapNotNull { all[it] }.map(::subject) }
        shownAt = SystemClock.elapsedRealtime()
        val study = Study(
            subjects = subjects.associateBy { it.id },
            shares = subjects.map { s -> Share(s.tone, (saved.get<Int>("$START${s.id}") ?: 0).coerceAtLeast(s.effort), s.effort) },
            card = running.card,
            answered = saved[ANSWERED] ?: 0,
            millis = saved[MILLIS] ?: 0,
        )
        subjects.zip(study.shares) { s, share -> saved["$START${s.id}"] = share.start }
        _screen.update { it.copy(study = study) }
        if (running.card == null) finished()
        prepare()
    }

    fun reveal(typed: String?) {
        _screen.update { s -> s.copy(study = s.study?.copy(revealed = true, typed = typed, refused = false)) }
        onDesk {
            val running = session ?: return@onDesk
            val before = running.card
            val receipt = running.settle() ?: return@onDesk
            publish(running.card == before && _screen.value.study?.revealed == true, refused = receipt == Receipt.REFUSED)
            prepare()
        }
    }

    fun act(act: Act) {
        val seen = _screen.value.study?.card?.ref ?: return
        val millis = SystemClock.elapsedRealtime() - shownAt
        onDesk {
            val running = session ?: return@onDesk
            val before = running.card
            val receipt = running.answer(seen, act, millis)
            val counts = act.isRating && before?.ref == seen && receipt != Receipt.REFUSED
            publish(answered = if (counts) 1 else 0, millis = if (counts) millis else 0, refused = receipt == Receipt.REFUSED)
            val done = count()
            if (counts) lernen.pace = lernen.pace.plus(millis, done)
            if (running.card == null) finished() else prepare()
        }
    }

    fun undo() = onDesk {
        val last = lernen.journal.open ?: return@onDesk
        if (session?.undo() != true) return@onDesk
        val rated = last.act.isRating
        publish(revealed = rated, answered = if (rated) -1 else 0, millis = if (rated) -last.millis else 0, back = true)
        count()
    }

    /** Leaving the screen: the answer must be in AnkiDroid before Android may stop the process. */
    fun leave() = runBlocking {
        saved[LEFT] = System.currentTimeMillis()
        withContext(desk) {
            val running = session ?: return@withContext
            runCatching { running.settle() }
            runCatching { publish(_screen.value.study?.revealed == true) }
        }
    }

    fun close() = onDesk { end() }

    /** AnkiDroid may only sync once it has the last answer. */
    fun handOver(then: () -> Unit) {
        viewModelScope.launch {
            if (session != null) close().join()
            then()
        }
    }

    private fun end() {
        session?.settle()
        session = null
        saved.remove<LongArray>(ORDER)
        saved.keys().filter { it.startsWith(START) || it == ANSWERED || it == MILLIS }.forEach { saved.remove<Any>(it) }
        showToday()
        _screen.update { it.copy(study = null, editing = null) }
    }

    /** Knowledge takes AnkiDroid a moment, so it runs in small steps and gives way to answers. */
    fun lookUpKnowledge() {
        if (lookingUp?.isActive == true) return
        lookingUp = onDesk {
            val subjects = anki.decks().filter { it.isTop && holdsCards(it) && !it.filtered }
            val fields = Knowledge.load(anki, subjects.map { it.id to it.name })
            _screen.update { it.copy(knowledge = fields) }
        }
    }

    fun edit() = onDesk {
        val note = session?.card?.ref?.noteId ?: return@onDesk
        val draft = drafts[note]
        _screen.update { s -> s.copy(editing = anki.fields(note).mapIndexed { i, f -> f.copy(value = draft?.getOrNull(i) ?: CardText.toEdit(f.value)) }) }
    }

    /** What was typed survives closing the sheet, until it is saved. */
    private val drafts = HashMap<Long, List<String>>()

    fun keepDraft(values: List<String>) {
        _screen.value.study?.card?.ref?.noteId?.let { drafts[it] = values }
        _screen.update { it.copy(editing = null) }
    }

    fun save(values: List<String>) = onDesk {
        val running = session ?: return@onDesk
        val note = running.card?.ref?.noteId ?: return@onDesk
        drafts[note] = values
        _screen.update { it.copy(editing = null) }
        // Only what was really changed is written, everything else keeps its exact form.
        val fields = anki.fields(note)
        val wanted = fields.mapIndexed { i, f -> values.getOrNull(i)?.takeIf { it != CardText.toEdit(f.value) }?.let(CardText::fromEdit) ?: f.value }
        if (wanted != fields.map { it.value }) anki.saveFields(note, wanted)
        check(anki.fields(note).map { it.value } == wanted) { "AnkiDroid did not keep the text" }
        drafts.remove(note)
        running.reread()
        publish(_screen.value.study?.revealed == true)
    }

    private fun publish(revealed: Boolean = false, answered: Int = 0, millis: Long = 0, refused: Boolean = false, back: Boolean = false) {
        val running = session ?: return
        val same = _screen.value.study?.card == running.card
        if (!same) shownAt = SystemClock.elapsedRealtime()
        _screen.update { s ->
            val study = s.study ?: return@update s
            s.copy(
                study = study.copy(
                    card = running.card,
                    revealed = revealed,
                    typed = study.typed.takeIf { same || revealed },
                    canUndo = running.canUndo,
                    back = back,
                    answered = study.answered + answered,
                    millis = study.millis + millis,
                    refused = refused,
                ),
            )
        }
        _screen.value.study?.let { saved[ANSWERED] = it.answered; saved[MILLIS] = it.millis }
    }

    /** Moves the progress line. Says by how many answers the day became shorter. */
    private fun count(): Int {
        val running = session ?: return 0
        val left = anki.decks().associate { it.id to it.effort }
        val before = _screen.value.study?.shares.orEmpty()
        _screen.update { s ->
            val study = s.study ?: return@update s
            s.copy(
                study = study.copy(
                    shares = study.subjects.keys.zip(study.shares) { id, share ->
                        val now = ((left[id] ?: 0) - running.saved(id)).coerceAtLeast(0)
                        share.copy(start = share.start.coerceAtLeast(now), left = now)
                    },
                ),
            )
        }
        return (before.sumOf { it.left } - _screen.value.study?.shares.orEmpty().sumOf { it.left }).coerceAtLeast(0)
    }

    private fun prepare() {
        session?.lookAhead()
        _screen.update { s -> s.copy(study = s.study?.copy(ahead = session?.ahead)) }
    }

    private fun finished() {
        _screen.update { s -> s.copy(study = s.study?.copy(later = anki.find(LATER).size)) }
        lookUpKnowledge()
    }

    private fun onDesk(block: suspend () -> Unit) = viewModelScope.launch(desk) {
        try {
            block()
        } catch (stop: CancellationException) {
            throw stop
        } catch (_: Exception) {
            _screen.update { it.copy(silent = true, status = runCatching { anki.status() }.getOrNull() ?: it.status) }
        }
    }

    private companion object {
        const val ORDER = "reihe"
        const val FRONT = "vorn"
        const val ANSWERED = "antworten"
        const val MILLIS = "dauer"
        const val START = "anfang-"
        const val LEFT = "verlassen"
        const val BREAK = 3 * 60 * 60 * 1000L
        const val TOMORROW = "is:review prop:due<=1 -is:suspended"
        const val LATER = "is:learn prop:due<=0 -is:suspended -is:buried"
    }
}
