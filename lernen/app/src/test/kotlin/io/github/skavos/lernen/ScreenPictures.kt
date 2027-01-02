package io.github.skavos.lernen

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Field
import io.github.skavos.lernen.card.MediaFolder
import io.github.skavos.lernen.study.Knowledge
import io.github.skavos.lernen.ui.Actions
import io.github.skavos.lernen.ui.App
import io.github.skavos.lernen.ui.CardSheet
import io.github.skavos.lernen.ui.KnowledgePage
import io.github.skavos.lernen.ui.LocalTones
import io.github.skavos.lernen.ui.SettingsSheet
import io.github.skavos.lernen.ui.Tones
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration
import kotlin.random.Random

/** Not a check, only pictures to look at. The card itself stays empty here, it needs a real phone. */
private val READY = AnkiStatus.Ready("2.25.3")

@RunWith(RobolectricTestRunner::class)
@Config(application = android.app.Application::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ScreenPictures {
    private val folder = System.getProperty("bilder")

    @Before
    fun onlyOnRequest() = assumeTrue(folder != null)

    private val subjects = listOf(
        Subject(1, "Psychologie", 12, 0), Subject(2, "Mathe", 7, 1), Subject(3, "Statistik", 5, 2), Subject(4, "Informatik", 0, 3),
    )
    private val open = subjects.filter { it.left > 0 }
    private val today = Today(open, subjects.filter { it.left == 0 }, "Was unterscheidet klassisches von operantem Konditionieren?", 6)
    private val fields = subjects.map { s ->
        val random = Random(s.id)
        Knowledge(s.id, FloatArray(listOf(412, 260, 148, 96)[s.id.toInt() - 1]) { if (random.nextInt(6) == 0) 0f else .55f + .45f * random.nextFloat() }.apply { sortDescending() })
    }
    private val study = FakeAnki(3, 2, 2).let { anki ->
        val session = io.github.skavos.lernen.study.StudySession(anki, MemoryJournal(), listOf(1, 2, 3)).also { it.start(); it.lookAhead() }
        Study(open.associateBy { it.id }, listOf(Share(0, 20, 12), Share(1, 9, 7), Share(2, 5, 5)), session.card, session.ahead)
    }
    private val home = Screen(READY, today, pictures = Pictures.LOCKED)

    @Test
    fun all() {
        val long = today.copy(
            open = (1..6).map { Subject(it.toLong(), listOf("Allgemeine Psychologie und Biopsychologie", "Lineare Algebra", "Analysis", "Statistik", "Programmieren", "Englisch")[it - 1], 40 - it * 3, it - 1) },
            done = listOf(Subject(8, "Logik", 0, 6), Subject(9, "Geschichte", 0, 7)), minutes = 48,
        )
        for ((size, qualifier) in listOf("gross" to "w412dp-h892dp", "klein" to "w360dp-h640dp")) for (night in listOf(false, true)) {
            val q = "$qualifier-${if (night) "night" else "notnight"}-xhdpi"
            val name = "$size-${if (night) "dunkel" else "hell"}"
            shot("$name-1-heute", q, home)
            shot("$name-2-viele", q, home.copy(today = long))
            shot("$name-3-fertig-heute", q, home.copy(today = Today(emptyList(), subjects.map { it.copy(left = 0) }, tomorrow = 21)))
            shot("$name-4-lernen", q, home.copy(study = study))
            shot("$name-5-antwort", q, home.copy(study = study.copy(revealed = true)))
            shot("$name-6-ende", q, home.copy(study = study.copy(card = null, canUndo = true, answered = 31, millis = 380_000, later = 2), knowledge = fields))
            shot("$name-7-bearbeiten", q, home.copy(study = study, editing = listOf(Field("Vorderseite", "Was ist Priming?"), Field("Rückseite", "Ein vorheriger Reiz beeinflusst,\nwie ein späterer verarbeitet wird."))))
            page("$name-8-wissen", q) { KnowledgePage(fields, { id -> subjects.first { it.id == id }.name }, { id -> subjects.first { it.id == id }.tone }, Modifier) }
            page("$name-9-einstellungen", q) { SettingsSheet(Pictures.LOCKED, {}, {}, {}, {}) }
            page("$name-9-karte", q) { CardSheet({}, {}, {}, {}) }
        }
        shot("schrift-1-heute", "w360dp-h640dp-notnight-xhdpi", home, 2f)
        shot("schrift-2-lernen", "w360dp-h640dp-notnight-xhdpi", home.copy(study = study.copy(canUndo = true)), 2f)
        shot("schrift-3-ende", "w360dp-h640dp-notnight-xhdpi", home.copy(study = study.copy(card = null, answered = 31, millis = 380_000), knowledge = fields), 2f)
        shot("start-1", "w412dp-h892dp-notnight-xhdpi", Screen(AnkiStatus.NoPermission))
        shot("start-2", "w412dp-h892dp-night-xhdpi", Screen(READY, silent = true))
    }

    private fun shot(name: String, qualifiers: String, screen: Screen, font: Float = 1f) =
        picture(name, qualifiers, font) { App(screen, MediaFolder(it), Nothing) }

    private fun page(name: String, qualifiers: String, content: @Composable () -> Unit) = picture(name, qualifiers, 1f) {
        val tones = if (isSystemInDarkTheme()) Tones.dark else Tones.day
        CompositionLocalProvider(LocalTones provides tones) { Box(Modifier.background(tones.ground)) { content() } }
    }

    private fun picture(name: String, qualifiers: String, font: Float, content: @Composable (ComponentActivity) -> Unit) {
        RuntimeEnvironment.setQualifiers(qualifiers)
        RuntimeEnvironment.setFontScale(font)
        val control = Robolectric.buildActivity(ComponentActivity::class.java).setup()
        val activity = control.get()
        activity.enableEdgeToEdge()
        activity.setContent { content(activity) }
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(3))
        val view = activity.window.decorView
        val picture = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(picture))
        File(folder, "$name.png").apply { parentFile?.mkdirs() }.outputStream().use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
        control.pause().stop().destroy()
    }

    private object Nothing : Actions {
        override fun allow() = Unit
        override fun openPictures() = Unit
        override fun openAnkiDroid() = Unit
        override fun openMissing() = Unit
        override fun sync() = Unit
        override fun retry() = Unit
        override fun front(subject: Subject) = Unit
        override fun start() = Unit
        override fun reveal(typed: String?) = Unit
        override fun act(act: io.github.skavos.lernen.anki.Act) = Unit
        override fun undo() = Unit
        override fun edit() = Unit
        override fun keepDraft(values: List<String>) = Unit
        override fun save(values: List<String>) = Unit
        override fun close() = Unit
        override fun lookUpKnowledge() = Unit
        override fun play(sound: String, asked: Boolean) = Unit
    }
}
