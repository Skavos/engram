package io.github.skavos.lernen.study

import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.CardContent
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.CardState
import io.github.skavos.lernen.anki.QueuedCard
import io.github.skavos.lernen.anki.Rating

data class ShownCard(val queued: QueuedCard, val content: CardContent, val state: CardState) {
    val ref get() = queued.ref
}

/** Survives the death of the process, so the last answer is never lost. */
interface Journal {
    var open: Answer?
}

/**
 * One pass through a deck. AnkiDroid decides what comes next, this class only carries cards and
 * answers back and forth.
 *
 * AnkiDroid's interface has no undo. Therefore the newest answer waits in the [journal] until
 * [settle] hands it over: when the next answer is revealed or when the app leaves the screen.
 * Until then [undo] costs nothing. The card shown meanwhile is the second one
 * from Anki's queue, which is the one Anki shows after the first is answered.
 *
 * Not thread-safe, all calls belong on one background thread.
 */
class StudySession(private val anki: Anki, private val journal: Journal, val deck: Long) {
    private val desk = AnswerDesk(anki)
    private var held: ShownCard? = null

    var card: ShownCard? = null
        private set

    val canUndo get() = held != null

    /** Hands over what an earlier, killed process left behind, then loads the first card. */
    fun start(): Receipt? {
        val left = recover()
        anki.selectDeck(deck)
        load()
        return left
    }

    fun recover(): Receipt? {
        val answer = journal.open ?: return null
        anki.selectDeck(answer.deck)
        val receipt = desk.hand(answer)
        journal.open = null
        return receipt
    }

    /** [seen] is the card the user looked at. Should it have changed meanwhile, nothing is answered. */
    fun answer(seen: CardRef, rating: Rating, millis: Long): Receipt? {
        val current = card?.takeIf { it.ref == seen } ?: return null
        val earlier = settle()
        if (earlier == Receipt.REFUSED) return earlier
        if (card?.ref != current.ref) return earlier

        val next = anki.queue(3).let { queue -> queue.getOrNull(queue.indexOfFirst { it.ref == current.ref } + 1) }
        journal.open = Answer(deck, current.ref, rating, millis, current.state.reps)
        held = current
        if (next == null || next.ref == current.ref) {
            // Nothing else is waiting: only Anki knows whether this card comes back.
            val receipt = settle()
            if (receipt != Receipt.REFUSED) load()
            return receipt
        }
        card = show(next)
        return earlier
    }

    fun undo(): Boolean {
        val back = held ?: return false
        journal.open = null
        held = null
        card = back
        return true
    }

    /** Hands over the waiting answer. Call it when the next answer is revealed and when leaving. */
    fun settle(): Receipt? {
        val answer = journal.open ?: return null
        val receipt = desk.hand(answer)
        val before = held
        journal.open = null
        held = null
        if (receipt == Receipt.REFUSED) card = before else keepInStep()
        return receipt
    }

    /** After a pause or a visit to AnkiDroid: keep the card if it is still right, else take Anki's. */
    fun refresh() {
        if (journal.open != null) return
        if (anki.selectedDeck() != deck) anki.selectDeck(deck)
        val current = card ?: return load()
        val now = runCatching { anki.state(current.ref) }.getOrNull()
        if (now != current.state) load() else keepInStep()
    }

    /**
     * Anki accepts the first card of its main queue and the first of its learning steps. If the
     * shown card is neither any more, it is replaced before anybody has answered it.
     */
    private fun keepInStep() {
        val current = card ?: return
        val queue = anki.queue(LOOK_AHEAD)
        val first = queue.firstOrNull()?.ref ?: return load()
        if (first == current.ref) return
        val fits = !current.state.inLearningSteps &&
            queue.firstOrNull { it.ref == current.ref || !anki.state(it.ref).inLearningSteps }?.ref == current.ref
        if (!fits) load()
    }

    private fun load() {
        card = anki.queue(1).firstOrNull()?.let(::show)
    }

    private fun show(queued: QueuedCard) = ShownCard(queued, anki.content(queued.ref), anki.state(queued.ref))

    private companion object {
        const val LOOK_AHEAD = 6
    }
}
