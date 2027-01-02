package io.github.skavos.lernen

import android.app.Application
import android.content.Context
import androidx.core.content.edit
import io.github.skavos.lernen.anki.Anki
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.anki.CardRef
import io.github.skavos.lernen.anki.Rating
import io.github.skavos.lernen.card.MediaFolder
import io.github.skavos.lernen.study.Answer
import io.github.skavos.lernen.study.Journal
import kotlinx.coroutines.asCoroutineDispatcher
import java.util.concurrent.Executors

class LernenApp : Application() {
    val anki: Anki by lazy { AnkiDroid(this) }
    val media by lazy { MediaFolder(this) }
    val journal: Journal by lazy { StoredJournal(this) }

    /** One thread for everything that talks to AnkiDroid, so nothing can overtake an answer. */
    val desk = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
}

/** Keeps the one waiting answer on disk. Written before the next card appears. */
class StoredJournal(context: Context) : Journal {
    private val store = context.getSharedPreferences("offene-antwort", Context.MODE_PRIVATE)

    override var open: Answer?
        get() = store.getString(KEY, null)?.split(' ')?.map { it.toLong() }?.let { (deck, note, ord, ease, millis, reps) ->
            Answer(deck, CardRef(note, ord.toInt()), Rating.entries.first { it.ease == ease.toInt() }, millis, reps.toInt())
        }
        set(value) = store.edit(commit = true) {
            if (value == null) remove(KEY)
            else putString(KEY, value.run { "$deck ${ref.noteId} ${ref.ord} ${rating.ease} $millis $repsBefore" })
        }

    private operator fun List<Long>.component6() = this[5]

    private companion object {
        const val KEY = "antwort"
    }
}
