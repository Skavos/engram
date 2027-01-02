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
    val parts get() = name.split("::")
}

/** AnkiDroid addresses a card by its note and its position in the note type. */
data class CardRef(val noteId: Long, val ord: Int)

/** A card from AnkiDroid's own study queue. [nextTimes] are Anki's labels for the four ratings. */
data class QueuedCard(val ref: CardRef, val nextTimes: List<String>)

/** What is needed to prove that an answer arrived. */
data class CardState(val reps: Int, val lapses: Int, val queue: Int, val interval: Int, val due: Long) {
    /** In the learning steps of today: Anki keeps these in a queue of their own. */
    val inLearningSteps get() = queue == 1
}

data class CardContent(
    val question: String,
    val answer: String,
    val css: String,
    val fields: Map<String, String>,
    val deckId: Long,
)

enum class Rating(val ease: Int) { AGAIN(1), HARD(2), GOOD(3), EASY(4) }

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

    fun content(ref: CardRef): CardContent

    fun state(ref: CardRef): CardState

    /**
     * Hands over one answer. AnkiDroid reports success even if its engine refused the answer, so
     * the caller must compare [state] before and after. Only [AnswerDesk] should call this.
     */
    fun submit(ref: CardRef, rating: Rating, millis: Long)
}
