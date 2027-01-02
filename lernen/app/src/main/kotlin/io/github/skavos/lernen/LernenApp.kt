package io.github.skavos.lernen

import android.app.Application
import android.content.Context
import androidx.core.content.edit
import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.card.MediaFolder
import io.github.skavos.lernen.study.Answer
import io.github.skavos.lernen.study.Journal
import io.github.skavos.lernen.study.Pace
import kotlinx.coroutines.asCoroutineDispatcher
import java.util.concurrent.Executors

class LernenApp : Application() {
    val anki: Anki by lazy { AnkiDroid(this) }
    val media by lazy { MediaFolder(this) }
    val journal: Journal by lazy { StoredJournal(this) }
    private val store by lazy { getSharedPreferences("lernen", MODE_PRIVATE) }

    /** A subject keeps the colour it got when it was seen first. */
    fun toneOf(deck: Long): Int {
        val key = "farbe-$deck"
        if (!store.contains(key)) store.edit { putInt(key, store.all.keys.count { it.startsWith("farbe-") }) }
        return store.getInt(key, 0)
    }

    var pace: Pace
        get() = Pace(store.getLong("tempo-zeit", 0), store.getInt("tempo-karten", 0))
        set(value) = value.faded().let { store.edit { putLong("tempo-zeit", it.millis).putInt("tempo-karten", it.answers) } }

    /** One thread for everything that talks to AnkiDroid, so nothing can overtake an answer. */
    val desk = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
}

/** Keeps the one waiting answer on disk. Written before the next card appears. */
class StoredJournal(context: Context) : Journal {
    private val store = context.getSharedPreferences("offene-antwort", Context.MODE_PRIVATE)

    override var open: Answer?
        get() = store.getString(KEY, null)?.split(' ')?.map { it.toLong() }?.let { (deck, note, ord, act, millis, reps) ->
            Answer(deck, CardRef(note, ord.toInt()), Act.entries.first { it.code == act.toInt() }, millis, reps.toInt())
        }
        set(value) = store.edit(commit = true) {
            if (value == null) remove(KEY)
            else putString(KEY, value.run { "$deck ${ref.noteId} ${ref.ord} ${act.code} $millis $repsBefore" })
        }

    private operator fun List<Long>.component6() = this[5]

    private companion object {
        const val KEY = "antwort"
    }
}
