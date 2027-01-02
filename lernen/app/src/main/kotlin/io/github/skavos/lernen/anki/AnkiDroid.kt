package io.github.skavos.lernen.anki

import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import org.json.JSONArray

/** [Anki] over AnkiDroid's public content provider, checked against AnkiDroid 2.25.3. */
class AnkiDroid(private val context: Context) : Anki {
    private val resolver = context.contentResolver

    override fun status(): AnkiStatus {
        val packages = context.packageManager
        val info = runCatching { packages.getPackageInfo(PACKAGE, 0) }.getOrNull() ?: return AnkiStatus.NotInstalled
        packages.resolveContentProvider(AUTHORITY, 0) ?: return AnkiStatus.ApiOff
        if (context.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED) return AnkiStatus.NoPermission
        return try {
            selectedDeck()
            AnkiStatus.Ready(info.versionName.orEmpty())
        } catch (_: IllegalStateException) {
            AnkiStatus.NoCollection
        }
    }

    override fun decks(): List<Deck> =
        query(DECKS, arrayOf("deck_id", "deck_name", "deck_count", "deck_dyn")) { c ->
            val counts = JSONArray(c.getString(2)) // learning, review, new
            Deck(
                id = c.getLong(0),
                name = c.getString(1),
                learning = counts.getInt(0),
                review = counts.getInt(1),
                new = counts.getInt(2),
                filtered = c.getString(3).let { it == "1" || it == "true" },
            )
        }

    override fun selectedDeck(): Long = query(SELECTED, arrayOf("deck_id")) { it.getLong(0) }.first()

    override fun selectDeck(id: Long): Boolean =
        resolver.update(SELECTED, ContentValues().apply { put("deck_id", id) }, null, null) > 0

    /** Without a deck id on purpose: with one, AnkiDroid switches decks twice and rebuilds its queue. */
    override fun queue(limit: Int) = schedule("limit=?", "$limit")

    /** Fine for a look from outside. AnkiDroid goes back to the selected deck by itself. */
    override fun peek(deck: Long) = schedule("limit=?,deckID=?", "1", "$deck").firstOrNull()

    private fun schedule(selection: String, vararg args: String) =
        query(SCHEDULE, arrayOf("note_id", "ord", "next_review_times"), selection, arrayOf(*args)) { c ->
            val times = JSONArray(c.getString(2))
            QueuedCard(CardRef(c.getLong(0), c.getInt(1)), List(times.length()) { clean(times.getString(it)) })
        }

    override fun content(ref: CardRef): CardContent {
        val (question, answer, deckId) =
            query(card(ref), arrayOf("question", "answer", "deck_id")) { Triple(it.getString(0), it.getString(1), it.getLong(2)) }.first()
        val (css, fields) = note(ref.noteId)
        return CardContent(question, answer, css, fields.associate { it.name to it.value }, deckId)
    }

    private fun note(id: Long): Pair<String, List<Field>> {
        val (model, values) =
            query(Uri.withAppendedPath(NOTES, "$id"), arrayOf("mid", "flds")) { it.getLong(0) to it.getString(1) }.first()
        val (css, names) =
            query(Uri.withAppendedPath(MODELS, "$model"), arrayOf("css", "field_names")) { it.getString(0) to it.getString(1) }.first()
        return css to names.split(SEPARATOR).zip(values.split(SEPARATOR), ::Field)
    }

    override fun fields(noteId: Long) = note(noteId).second

    override fun saveFields(noteId: Long, values: List<String>) {
        resolver.update(Uri.withAppendedPath(NOTES, "$noteId"), ContentValues().apply { put("flds", values.joinToString("$SEPARATOR")) }, null, null)
    }

    /** Only the id on purpose: for anything more, AnkiDroid loads and renders every single card. */
    override fun find(search: String): LongArray = query(CARDS, arrayOf("_id"), search) { it.getLong(0) }.toLongArray()

    override fun state(ref: CardRef): CardState =
        query(card(ref), arrayOf("reps", "lapses", "queue", "interval", "due")) {
            CardState(it.getInt(0), it.getInt(1), it.getInt(2), it.getInt(3), it.getLong(4))
        }.first()

    override fun submit(ref: CardRef, act: Act, millis: Long) {
        val values = ContentValues().apply {
            put("note_id", ref.noteId)
            put("ord", ref.ord)
            when (act) {
                Act.TOMORROW -> put("buried", 1)
                Act.NEVER -> put("suspended", 1)
                else -> {
                    put("answer_ease", act.code)
                    put("time_taken", millis)
                }
            }
        }
        resolver.update(SCHEDULE, values, null, null)
    }

    private fun card(ref: CardRef) = NOTES.buildUpon().appendPath("${ref.noteId}").appendPath("cards").appendPath("${ref.ord}").build()

    private fun <T> query(uri: Uri, columns: Array<String>, selection: String? = null, args: Array<String>? = null, row: (Cursor) -> T): List<T> =
        resolver.query(uri, columns, selection, args, null)?.use { c -> buildList { while (c.moveToNext()) add(row(c)) } }.orEmpty()

    companion object {
        const val PACKAGE = "com.ichi2.anki"
        const val AUTHORITY = "$PACKAGE.flashcards"
        const val PERMISSION = "$PACKAGE.permission.READ_WRITE_DATABASE"
        private const val SEPARATOR = '\u001f'
        private val ROOT = Uri.parse("content://$AUTHORITY")
        private val DECKS = Uri.withAppendedPath(ROOT, "decks")
        private val SELECTED = Uri.withAppendedPath(ROOT, "selected_deck")
        private val SCHEDULE = Uri.withAppendedPath(ROOT, "schedule")
        private val NOTES = Uri.withAppendedPath(ROOT, "notes")
        private val CARDS = Uri.withAppendedPath(ROOT, "cards")
        private val MODELS = Uri.withAppendedPath(ROOT, "models")

        /** Anki wraps its time labels in invisible direction marks. */
        private fun clean(label: String) = label.filterNot { it in '\u2066'..'\u2069' }
    }
}
