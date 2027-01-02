package io.github.skavos.lernen.study

import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.CardContent
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.CardState
import io.github.skavos.lernen.anki.QueuedCard

/** [deck] is the subject it was studied in, not the subdeck the card lies in. */
data class ShownCard(val deck: Long, val queued: QueuedCard, val content: CardContent, val state: CardState) {
    val ref get() = queued.ref
}

/** Survives the death of the process, so the last answer is never lost. */
interface Journal {
    var open: Answer?
}

/**
 * One pass through the day: [decks] one after the other, each until AnkiDroid has nothing left in
 * it. What comes next inside a deck is up to AnkiDroid, this class only carries cards and answers
 * back and forth.
 *
 * AnkiDroid's interface has no undo. Therefore the newest answer waits in the [journal] until
 * [settle] hands it over: when the next answer is revealed or when the app leaves the screen.
 * Until then [undo] costs nothing. The card shown meanwhile is the second one
 * from Anki's queue, which is the one Anki shows after the first is answered.
 *
 * Not thread-safe, all calls belong on one background thread.
 */
class StudySession(private val anki: Anki, private val journal: Journal, private val decks: List<Long>) {
    private val desk = AnswerDesk(anki)
    private var held: ShownCard? = null

    private var at: Long? = null

    var card: ShownCard? = null
        private set(value) {
            field = value
            if (value != null) at = value.deck
        }

    /** The card that will most likely follow, so its page can be drawn early. Never relied upon. */
    var ahead: ShownCard? = null
        private set

    val canUndo get() = held != null

    /** What the waiting answer already took off a deck's effort, although Anki still counts it. */
    fun saved(deck: Long) = held?.takeIf { it.deck == deck }?.let { journal.open?.act?.saves(it.state) } ?: 0

    /** Hands over what an earlier, killed process left behind, then loads the first card. */
    fun start(): Receipt? {
        val left = recover()
        load()
        return left
    }

    fun recover(): Receipt? {
        val answer = journal.open ?: return null
        val receipt = desk.hand(answer)
        journal.open = null
        return receipt
    }

    /** [seen] is the card the user looked at. Should it have changed meanwhile, nothing is answered. */
    fun answer(seen: CardRef, act: Act, millis: Long): Receipt? {
        val current = card?.takeIf { it.ref == seen } ?: return null
        val earlier = settle()
        if (earlier == Receipt.REFUSED) return earlier
        if (card?.ref != current.ref) return earlier

        select(current.deck)
        val next = after(current)
        journal.open = Answer(current.deck, current.ref, act, millis, current.state.reps)
        held = current
        if (next == null && !act.endsDayOf(current.state)) {
            // Nothing else is waiting here: only Anki knows whether this card comes back.
            card = null
            return settle()
        }
        card = next?.let { show(current.deck, it) } ?: firstOf(decks.startingAt(current.deck).drop(1))
        return earlier
    }

    fun undo(): Boolean {
        val back = held ?: return false
        journal.open = null
        held = null
        ahead = card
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
        if (receipt == Receipt.REFUSED) card = before else if (card == null) load() else keepInStep()
        return receipt
    }

    /** After a pause or a visit to AnkiDroid: keep the card if it is still right, else take Anki's. */
    fun refresh() {
        if (journal.open != null) return
        val current = card ?: return load()
        val now = runCatching { anki.state(current.ref) }.getOrNull()
        if (now != current.state) load() else keepInStep()
    }

    /** The text of the shown card was changed. */
    fun reread() {
        ahead = null
        card = card?.let { show(it.deck, it.queued) }
    }

    /** Fetches the following card in advance. Costs nothing if it turns out to be another one. */
    fun lookAhead() {
        val current = card ?: return
        if (!select(current.deck)) return
        ahead = after(current)?.let { show(current.deck, it) }
    }

    /**
     * Anki accepts the first card of its main queue and the first of its learning steps. If the
     * shown card is neither any more, it is replaced before anybody has answered it.
     */
    private fun keepInStep() {
        val current = card ?: return
        if (!select(current.deck)) return load()
        val queue = anki.queue(LOOK_AHEAD)
        val first = queue.firstOrNull()?.ref ?: return load()
        if (first == current.ref) return
        val fits = !current.state.inLearningSteps &&
            queue.firstOrNull { it.ref == current.ref || !anki.state(it.ref).inLearningSteps }?.ref == current.ref
        if (!fits) load()
    }

    private fun after(current: ShownCard): QueuedCard? {
        for (limit in listOf(3, 50)) {
            val queue = anki.queue(limit)
            val next = queue.indexOfFirst { it.ref == current.ref } + 1
            if (next < queue.size) return queue[next]
            if (queue.size < limit) return null
        }
        return null
    }

    /** Stays in the deck as long as Anki has something there, then goes on to the next one. */
    private fun load() {
        card = firstOf(decks.startingAt(at))
    }

    private fun firstOf(order: List<Long>) = order.firstNotNullOfOrNull { deck ->
        if (!select(deck)) null else anki.queue(1).firstOrNull()?.let { show(deck, it) }
    }

    private fun List<Long>.startingAt(deck: Long?) = indexOf(deck).coerceAtLeast(0).let { drop(it) + take(it) }

    /** False if the deck was deleted meanwhile. Anki's queue would then belong to another one. */
    private fun select(deck: Long) = anki.selectedDeck() == deck || anki.selectDeck(deck)

    private fun show(deck: Long, queued: QueuedCard): ShownCard {
        val state = anki.state(queued.ref)
        ahead?.let { if (it.ref == queued.ref && it.deck == deck && it.state == state) return it.copy(queued = queued) }
        return ShownCard(deck, queued, anki.content(queued.ref), state)
    }

    private companion object {
        const val LOOK_AHEAD = 6
    }
}
