package io.github.skavos.lernen.study

import io.github.skavos.lernen.anki.Anki
import kotlinx.coroutines.yield

/** How likely each card of a subject is known right now, best first. New cards are 0. */
class Knowledge(val deck: Long, val levels: FloatArray) {
    val total get() = levels.size
    val known get() = levels.sum().let { Math.round(it) }

    companion object {
        /**
         * AnkiDroid's interface has no number for this, but its search knows it ("prop:r"). Every
         * step asks for ids only and lets waiting answers pass in between.
         */
        suspend fun load(anki: Anki, subjects: List<Pair<Long, String>>): List<Knowledge> {
            val level = HashMap<Long, Float>()
            EDGES.zipWithNext { from, to ->
                yield()
                val upper = if (to < 1f) " prop:r<$to" else ""
                anki.find("prop:r>=$from$upper -is:new -is:suspended").forEach { level[it] = (from + to) / 2 }
            }
            return subjects.map { (deck, name) ->
                yield()
                val cards = anki.find("${deckSearch(name)} -is:suspended")
                Knowledge(deck, FloatArray(cards.size) { level[cards[it]] ?: 0f }.apply { sortDescending() })
            }
        }

        fun deckSearch(name: String) = "\"deck:${name.replace(Regex("""[\\"*_]""")) { "\\" + it.value }}\""

        private val EDGES = listOf(0f, .2f, .4f, .5f, .6f, .7f, .75f, .8f, .85f, .88f, .9f, .92f, .94f, .96f, .98f, 1f)
    }
}

/** Learns from the user's own pace how long the rest will take. Says nothing before it knows. */
data class Pace(val millis: Long = 0, val cards: Int = 0) {
    fun plus(millis: Long, cards: Int) = Pace(this.millis + millis.coerceAtMost(LONGEST), this.cards + cards)

    fun minutes(left: Int): Int? = if (cards < ENOUGH) null else Math.round(left * millis / 60_000.0 / cards).toInt().coerceAtLeast(1)

    /** Old days fade, so the estimate follows a changed pace. */
    fun faded() = if (cards > 2000) Pace(millis / 2, cards / 2) else this

    private companion object {
        const val ENOUGH = 20
        const val LONGEST = 90_000L
    }
}
