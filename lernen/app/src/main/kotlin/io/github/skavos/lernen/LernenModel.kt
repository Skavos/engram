package io.github.skavos.lernen

import android.app.Application
import android.os.SystemClock
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Deck
import io.github.skavos.lernen.anki.Rating
import io.github.skavos.lernen.study.Receipt
import io.github.skavos.lernen.study.ShownCard
import io.github.skavos.lernen.study.StudySession
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext

data class Study(
    val deck: Deck,
    val left: Int,
    val card: ShownCard?,
    val revealed: Boolean = false,
    val typed: String? = null,
    val canUndo: Boolean = false,
    val answered: Int = 0,
    val problem: String? = null,
)

data class Screen(
    val status: AnkiStatus? = null,
    val decks: List<Deck> = emptyList(),
    val study: Study? = null,
    val pictures: Boolean = true,
)

class LernenModel(app: Application, private val saved: SavedStateHandle) : AndroidViewModel(app) {
    private val lernen = app as LernenApp
    private val anki = lernen.anki
    private val desk = lernen.desk
    private var session: StudySession? = null
    private var shownAt = 0L

    private val _screen = MutableStateFlow(Screen())
    val screen: StateFlow<Screen> = _screen

    /** Called whenever the app comes to the front: AnkiDroid may have been used meanwhile. */
    fun refresh() = onDesk {
        val status = anki.status()
        _screen.update { it.copy(status = status, pictures = lernen.media.granted != null) }
        if (status !is AnkiStatus.Ready) return@onDesk
        val running = session
        if (running != null) {
            val before = running.card
            running.refresh()
            publish(revealed = running.card == before && _screen.value.study?.revealed == true)
        } else {
            val decks = anki.decks()
            _screen.update { it.copy(decks = decks) }
            val reopen = saved.get<Long>(DECK)?.let { id -> decks.firstOrNull { it.id == id } }
            if (reopen != null) begin(reopen) else StudySession(anki, lernen.journal, anki.selectedDeck()).recover()
        }
    }

    fun open(deck: Deck) = onDesk { begin(deck) }

    private fun begin(deck: Deck) {
        saved[DECK] = deck.id
        session = StudySession(anki, lernen.journal, deck.id).also { it.start() }
        _screen.update { it.copy(study = Study(deck, deck.total, session?.card)) }
        publish()
    }

    fun reveal(typed: String?) {
        _screen.update { s -> s.copy(study = s.study?.copy(revealed = true, typed = typed)) }
        handOver()
    }

    fun answer(rating: Rating) {
        val seen = _screen.value.study?.card?.ref ?: return
        val millis = SystemClock.elapsedRealtime() - shownAt
        onDesk {
            val running = session ?: return@onDesk
            val counted = running.card?.ref == seen
            val receipt = running.answer(seen, rating, millis)
            publish(answered = if (counted && receipt != Receipt.REFUSED) 1 else 0, problem = receipt.takeIf { it == Receipt.REFUSED })
        }
    }

    fun undo() = onDesk { if (session?.undo() == true) publish(revealed = true, answered = -1) }

    /** Hands the waiting answer over and shows its card again should AnkiDroid refuse it. */
    private fun handOver() = onDesk {
        val running = session ?: return@onDesk
        val before = running.card
        val receipt = running.settle() ?: return@onDesk
        publish(
            revealed = running.card == before && _screen.value.study?.revealed == true,
            problem = receipt.takeIf { it == Receipt.REFUSED },
        )
    }

    /** Leaving the screen: the answer must be in AnkiDroid before Android may stop the process. */
    fun leave() {
        runBlocking { withContext(desk) { runCatching { session?.settle() }; if (session != null) publish(_screen.value.study?.revealed == true) } }
    }

    fun close() = onDesk {
        session?.settle()
        session = null
        saved.remove<Long>(DECK)
        _screen.update { it.copy(study = null, decks = anki.decks()) }
    }

    private fun publish(revealed: Boolean = false, answered: Int = 0, problem: Receipt? = null) {
        val running = session ?: return
        val same = _screen.value.study?.card == running.card
        if (!same) shownAt = SystemClock.elapsedRealtime()
        val deck = anki.decks().firstOrNull { it.id == running.deck }
        _screen.update { s ->
            val study = s.study ?: return@update s
            s.copy(
                study = study.copy(
                    left = deck?.total ?: study.left,
                    card = running.card,
                    revealed = revealed,
                    typed = study.typed.takeIf { same || revealed },
                    canUndo = running.canUndo,
                    answered = study.answered + answered,
                    problem = problem?.let { "AnkiDroid hat die Antwort nicht angenommen. Bitte noch einmal." },
                ),
            )
        }
    }

    private fun onDesk(block: suspend () -> Unit) = viewModelScope.launch(desk) { block() }

    private companion object {
        const val DECK = "stapel"
    }
}
