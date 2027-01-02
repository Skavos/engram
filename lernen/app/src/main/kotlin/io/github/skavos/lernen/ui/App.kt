package io.github.skavos.lernen.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.skavos.lernen.Screen
import io.github.skavos.lernen.Subject
import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.card.MediaFolder

/** Everything the pages can ask for. */
interface Actions {
    fun allow()
    fun openPictures()
    fun openAnkiDroid()

    /** A picture or sound the app may not read. */
    fun openMissing()
    fun sync()
    fun retry()
    fun front(subject: Subject)
    fun start()
    fun reveal(typed: String?)
    fun act(act: Act)
    fun undo()
    fun edit()
    fun keepDraft(values: List<String>)
    fun save(values: List<String>)
    fun close()
    fun lookUpKnowledge()
    fun play(sound: String, asked: Boolean)
}

private enum class Place { SETUP, HOME, STUDY, DONE }

@Composable
fun App(screen: Screen, media: MediaFolder, on: Actions) =
    CompositionLocalProvider(LocalTones provides if (isSystemInDarkTheme()) Tones.dark else Tones.day) {
        val c = LocalTones.current
        val context = LocalContext.current
        var from by remember { mutableStateOf<Rect?>(null) }
        var settings by remember { mutableStateOf(false) }
        var more by remember { mutableStateOf(false) }
        // Created early and kept, so the first card is as quick as all others.
        var round by remember { mutableIntStateOf(0) }
        val pages = remember(round) { CardPages(context, media, { on.play(it, asked = true) }, on::openMissing) { round++ } }
        DisposableEffect(pages) { onDispose { pages.destroy() } }

        val study = screen.study
        val place = when {
            screen.silent || (screen.status != null && screen.status !is AnkiStatus.Ready) -> Place.SETUP
            study == null -> Place.HOME
            study.card == null -> Place.DONE
            else -> Place.STUDY
        }
        BackHandler(study != null) { on.close() }
        Box(Modifier.fillMaxSize().background(c.ground)) {
            if (screen.status != null) AnimatedContent(
                place,
                transitionSpec = {
                    if (targetState == Place.STUDY) fadeIn(tween(1)) togetherWith fadeOut(tween(180))
                    else fadeIn(tween(320, 60)) + scaleIn(tween(420, 60, easeOut), .97f) togetherWith fadeOut(tween(160)) + scaleOut(tween(200), .98f)
                },
                label = "place",
            ) { shown ->
                when (shown) {
                    Place.SETUP -> Setup(screen, on)
                    Place.HOME -> Home(screen, on, { from = it; pages.clear(); on.start() }) { settings = true }
                    Place.STUDY -> study?.let { now ->
                        KeepAwake()
                        key(pages) { StudyPage(now, pages, screen.pictures, from, on::reveal, on::act, on::undo, { more = true }, on::close, { on.play(it, asked = false) }) }
                    }
                    Place.DONE -> study?.let { DonePage(it, screen.knowledge, on::undo, on::sync, on::close) }
                }
            }
            if (more && place == Place.STUDY) CardSheet({ more = false }, on::edit, { on.act(Act.TOMORROW) }, { on.act(Act.NEVER) })
            if (settings) SettingsSheet(screen.pictures, { settings = false }, on::openPictures, on::sync, on::openAnkiDroid)
            screen.editing?.let { EditSheet(it, on::keepDraft, on::save) }
        }
    }

@Composable
private fun Home(screen: Screen, on: Actions, onStart: (Rect?) -> Unit, onSettings: () -> Unit) {
    var knowing by rememberSaveable { mutableStateOf(false) }
    val today = screen.today ?: return
    BackHandler(knowing) { knowing = false }
    Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
        AnimatedContent(
            knowing, Modifier.weight(1f),
            transitionSpec = { fadeIn(tween(260, 40)) + scaleIn(tween(360, 40, easeOut), .985f) togetherWith fadeOut(tween(120)) }, label = "tab",
        ) { page ->
            if (page) KnowledgePage(screen.knowledge, { id -> today.subject(id)?.name.orEmpty() }, { id -> today.subject(id)?.tone ?: 0 }, Modifier)
            else TodayPage(today, on::front, onStart, onSettings, Modifier)
        }
        Tabs(knowing) { if (it) on.lookUpKnowledge(); knowing = it }
    }
}

private fun io.github.skavos.lernen.Today.subject(id: Long) = (open + done).firstOrNull { it.id == id }

@Composable
private fun Tabs(knowing: Boolean, onPick: (Boolean) -> Unit) = LocalTones.current.let { c ->
    Box(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 10.dp), Alignment.Center) {
        Row(Modifier.background(c.sheet, CircleShape).border(.6.dp, c.line, CircleShape).padding(4.dp), Arrangement.spacedBy(2.dp)) {
            for ((page, sign, word) in listOf(Triple(false, Sign.TODAY, "Heute"), Triple(true, Sign.KNOWLEDGE, "Wissen"))) Column(
                Modifier.press(role = Role.Tab) { onPick(page) }.semantics { selected = page == knowing }
                    .background(if (page == knowing) c.fill else c.sheet, CircleShape).widthIn(min = 96.dp).padding(16.dp, 7.dp),
                Arrangement.spacedBy(1.dp), Alignment.CenterHorizontally,
            ) {
                Icon(sign)
                Words(word, Type.tab)
            }
        }
    }
}

@Composable
private fun Setup(screen: Screen, on: Actions) = Column(Modifier.fillMaxSize().safeDrawingPadding().padding(24.dp, 20.dp), Arrangement.Bottom) {
    val (title, text, key) = when {
        screen.status == AnkiStatus.NotInstalled -> Triple("AnkiDroid fehlt", "Deine Karten liegen in AnkiDroid. Installiere es zuerst und öffne es einmal.", null)
        screen.status == AnkiStatus.NoPermission -> Triple("Lernen", "Deine Karten und dein Lernstand bleiben in AnkiDroid.", "Zugriff erlauben" to on::allow)
        screen.status == AnkiStatus.ApiOff -> Triple("Kein Zugriff", "Schalte in AnkiDroid unter Einstellungen, Erweitert die AnkiDroid-API ein.", "AnkiDroid öffnen" to on::openAnkiDroid)
        screen.status == AnkiStatus.NoCollection -> Triple("Noch keine Karten", "Öffne AnkiDroid einmal, damit deine Sammlung angelegt wird.", "AnkiDroid öffnen" to on::openAnkiDroid)
        else -> Triple("AnkiDroid antwortet nicht", "Vielleicht gleicht es gerade ab. Deine letzte Antwort ist gesichert.", "Nochmal versuchen" to on::retry)
    }
    Words(title, Type.title)
    Words(text, color = LocalTones.current.quiet, modifier = Modifier.padding(top = 8.dp, bottom = 26.dp))
    if (key != null) MainKey(key.first, Modifier.fillMaxWidth()) { key.second() }
}

@Composable
private fun KeepAwake() {
    val view = LocalView.current
    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }
}
