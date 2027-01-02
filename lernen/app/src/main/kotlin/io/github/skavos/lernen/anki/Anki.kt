package io.github.skavos.lernen.anki

/** A deck exactly as AnkiDroid counts it, limits for today already applied. */
data class Deck(
    val id: Long,
    val name: String,
    val new: Int,
    val learning: Int,
    val review: Int,
    val filtered: Boolean = false,
) {
    val total get() = new + learning + review

    /** Answers that are still needed. Anki counts a new card once, but it usually takes two. */
    val effort get() = new * 2 + learning + review
    val parts get() = name.split("::")
    val isTop get() = parts.size == 1
}

/** AnkiDroid addresses a card by its note and its position in the note type. */
data class CardRef(val noteId: Long, val ord: Int)

/** A card from AnkiDroid's own study queue. [nextTimes] are Anki's labels for the four ratings. */
data class QueuedCard(val ref: CardRef, val nextTimes: List<String>)

/** What is needed to prove that an answer arrived. */
data class CardState(val reps: Int, val lapses: Int, val queue: Int, val interval: Int, val due: Long) {
    val isNew get() = queue == 0

    /** In the learning steps of today: Anki keeps these in a queue of their own. */
    val inLearningSteps get() = queue == 1
    val isReview get() = queue == 2
    val isBuried get() = queue == -2 || queue == -3
    val isSuspended get() = queue == -1
}

data class CardContent(
    val question: String,
    val answer: String,
    val css: String,
    val fields: Map<String, String>,
    val deckId: Long,
)

/** What can be done with a card. The first four are Anki's ratings, the numbers are its eases. */
enum class Act(val code: Int) {
    AGAIN(1), HARD(2), GOOD(3), EASY(4),

    /** Anki's "bury": not today. */
    TOMORROW(5),

    /** Anki's "suspend": not until the user wakes it up in AnkiDroid. */
    NEVER(6);

    val isRating get() = code <= 4

    /** True only if this act is certain to end the card's day, whatever the deck's options say. */
    fun endsDayOf(state: CardState) = !isRating || (state.isReview && this != AGAIN)

    /** By how much it shortens [Deck.effort], as far as that is certain before Anki has it. */
    fun saves(state: CardState) = (if (state.isNew) 1 else 0) + (if (endsDayOf(state)) 1 else 0)
}

data class Field(val name: String, val value: String)

sealed interface AnkiStatus {
    data object NotInstalled : AnkiStatus

    /** Installed, but switched off in AnkiDroid: Settings, Advanced, "AnkiDroid API". */
    data object ApiOff : AnkiStatus

    data object NoPermission : AnkiStatus

    /** AnkiDroid was never opened, so there is no collection yet. */
    data object NoCollection : AnkiStatus

    data class Ready(val version: String) : AnkiStatus
}

/**
 * Everything this app may do with Anki. It never touches the database itself. Planning, limits,
 * siblings, learning steps and FSRS all stay in AnkiDroid.
 */
interface Anki {
    fun status(): AnkiStatus

    fun decks(): List<Deck>

    fun selectedDeck(): Long

    fun selectDeck(id: Long): Boolean

    /** The next cards of the selected deck, in Anki's order. */
    fun queue(limit: Int): List<QueuedCard>

    /** The next card of any deck, without leaving AnkiDroid on another deck than before. */
    fun peek(deck: Long): QueuedCard?

    fun content(ref: CardRef): CardContent

    fun state(ref: CardRef): CardState

    /**
     * Hands over one answer. AnkiDroid reports success even if its engine refused the answer, so
     * the caller must compare [state] before and after. Only [AnswerDesk] should call this.
     */
    fun submit(ref: CardRef, act: Act, millis: Long)

    /** Card ids for a search in Anki's own search language. */
    fun find(search: String): LongArray

    fun fields(noteId: Long): List<Field>

    fun saveFields(noteId: Long, values: List<String>)
}
