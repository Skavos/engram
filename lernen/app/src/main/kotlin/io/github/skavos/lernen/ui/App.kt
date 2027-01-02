package io.github.skavos.lernen.ui

import android.webkit.WebView
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import io.github.skavos.lernen.Screen
import io.github.skavos.lernen.Study
import io.github.skavos.lernen.anki.AnkiStatus
import io.github.skavos.lernen.anki.Deck
import io.github.skavos.lernen.anki.Rating
import io.github.skavos.lernen.card.CardHtml
import io.github.skavos.lernen.card.CardView
import io.github.skavos.lernen.card.MediaFolder

// Plain on purpose. This screen proves the technology, the look is decided separately.
private class Tones(val ground: Color, val sheet: Color, val text: Color, val quiet: Color, val accent: Color)

@Composable
private fun tones() = if (isSystemInDarkTheme()) Tones(Color.Black, Color(0xFF1C1C1E), Color.White, Color(0xFFAEAEB2), Color(0xFF6CB0FF))
else Tones(Color(0xFFF2F2F7), Color.White, Color.Black, Color(0xFF5B5B60), Color(0xFF0059C9))

@Composable
fun App(
    screen: Screen,
    media: MediaFolder,
    onPermission: () -> Unit,
    onFolder: () -> Unit,
    onAnkiDroid: () -> Unit,
    onOpen: (Deck) -> Unit,
    onReveal: (String?) -> Unit,
    onAnswer: (Rating) -> Unit,
    onUndo: () -> Unit,
    onClose: () -> Unit,
    onSound: (String) -> Unit,
) {
    val c = tones()
    Box(Modifier.fillMaxSize().background(c.ground).safeDrawingPadding()) {
        when (screen.status) {
            null -> Unit
            is AnkiStatus.Ready -> screen.study?.let { StudyPage(it, media, c, onReveal, onAnswer, onUndo, onClose, onSound) }
                ?: DeckPage(screen, c, onOpen, onFolder)
            AnkiStatus.NoPermission -> Setup(c, "Deine Karten bleiben in AnkiDroid. Lernen zeigt sie nur an.", "Zugriff erlauben", onPermission)
            AnkiStatus.NotInstalled -> Setup(c, "AnkiDroid fehlt auf diesem Handy.", null) {}
            AnkiStatus.ApiOff -> Setup(c, "AnkiDroid lässt gerade keine anderen Apps zu. Schalte dort unter Einstellungen, Erweitert die AnkiDroid-API ein.", "AnkiDroid öffnen", onAnkiDroid)
            AnkiStatus.NoCollection -> Setup(c, "Öffne AnkiDroid einmal, damit deine Sammlung angelegt wird.", "AnkiDroid öffnen", onAnkiDroid)
        }
    }
}

@Composable
private fun Words(text: String, color: Color, size: Int = 17, weight: FontWeight = FontWeight.Normal, modifier: Modifier = Modifier, align: TextAlign = TextAlign.Start) =
    BasicText(text, modifier, TextStyle(color = color, fontSize = size.sp, lineHeight = (size * 1.3).sp, fontWeight = weight, textAlign = align, fontFeatureSettings = "tnum"))

@Composable
private fun Setup(c: Tones, text: String, action: String?, onAction: () -> Unit) =
    Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.Bottom)) {
        Words("Lernen", c.text, 34, FontWeight.Bold)
        Words(text, c.text)
        if (action != null) Key(action, c.accent, Color.White, Modifier.fillMaxWidth(), onAction)
    }

@Composable
private fun Key(text: String, fill: Color, ink: Color, modifier: Modifier, onClick: () -> Unit) =
    Box(modifier.clip(RoundedCornerShape(14.dp)).background(fill).clickable(role = Role.Button, onClick = onClick).heightIn(min = 52.dp).padding(8.dp), Alignment.Center) {
        Words(text, ink, 17, FontWeight.SemiBold, align = TextAlign.Center)
    }

@Composable
private fun DeckPage(screen: Screen, c: Tones, onOpen: (Deck) -> Unit, onFolder: () -> Unit) =
    LazyColumn(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        item { Words("Lernen", c.text, 34, FontWeight.Bold, Modifier.padding(4.dp, 40.dp, 4.dp, 16.dp)) }
        items(screen.decks, key = { it.id }) { deck ->
            Row(
                Modifier.fillMaxWidth().background(c.sheet).clickable { onOpen(deck) }.heightIn(min = 52.dp)
                    .padding(start = (16 + 20 * (deck.parts.size - 1)).dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Words(deck.parts.last(), c.text, modifier = Modifier.weight(1f))
                Words(if (deck.total == 0) "fertig" else "${deck.total}", c.quiet)
            }
        }
        if (!screen.pictures) item {
            Words("Bilder und Töne freigeben", c.accent, modifier = Modifier.padding(top = 20.dp).clickable(onClick = onFolder).padding(4.dp, 14.dp))
        }
    }

@Composable
private fun StudyPage(
    study: Study,
    media: MediaFolder,
    c: Tones,
    onReveal: (String?) -> Unit,
    onAnswer: (Rating) -> Unit,
    onUndo: () -> Unit,
    onClose: () -> Unit,
    onSound: (String) -> Unit,
) = Column(Modifier.fillMaxSize()) {
    val context = LocalContext.current
    var round by remember { mutableIntStateOf(0) }
    val page = remember(round) { CardView(context, media, onSound, onLost = { round++ }) }
    DisposableEffect(page) { onDispose { page.destroy() } }
    val night = isSystemInDarkTheme()
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Words("Aufhören", c.accent, modifier = Modifier.clickable(onClick = onClose).padding(12.dp, 14.dp))
        Words(if (study.card == null) "" else "Noch ${study.left}", c.quiet, 15, modifier = Modifier.weight(1f), align = TextAlign.Center)
        Words("Aufhören", Color.Transparent, modifier = Modifier.clearAndSetSemantics {}.padding(12.dp, 14.dp))
    }
    val card = study.card
    LaunchedEffect(page, card, study.revealed, night) {
        if (card == null) return@LaunchedEffect
        val content = card.content
        val html = if (study.revealed) CardHtml.answer(content.answer, CardHtml.typedField(content.answer)?.let(content.fields::get), study.typed)
        else CardHtml.question(content.question)
        page.show(CardHtml.call(html, content.css, card.ref.ord, night, study.revealed))
        val sounds = CardHtml.sounds(if (study.revealed) content.answer else content.question)
        val heard = if (study.revealed) CardHtml.sounds(content.question) else emptyList()
        sounds.firstOrNull { it !in heard }?.let(onSound)
    }
    if (card == null) {
        Column(Modifier.weight(1f).fillMaxWidth().padding(24.dp), Arrangement.Center) {
            Words("Für heute fertig.", c.text, 28, FontWeight.Bold)
            Words("${study.answered} Antworten sind in AnkiDroid gespeichert.", c.quiet, modifier = Modifier.padding(top = 8.dp))
        }
        Key("Zurück", c.accent, Color.White, Modifier.fillMaxWidth().padding(16.dp), onClose)
        return@Column
    }
    key(page) { AndroidView({ page as WebView }, Modifier.weight(1f).fillMaxWidth()) }
    study.problem?.let { Words(it, c.text, 15, modifier = Modifier.padding(16.dp, 8.dp)) }
    Row(Modifier.fillMaxWidth().padding(16.dp), Arrangement.spacedBy(8.dp)) {
        // Right where the thumb is when a slip is noticed. Gone once the next answer is open.
        if (!study.revealed && study.canUndo) Key("Zurück", c.sheet, c.text, Modifier, onUndo)
        if (!study.revealed) Key("Antwort zeigen", c.accent, Color.White, Modifier.weight(1f)) {
            page.evaluateJavascript("(document.getElementById('typeans')||{}).value||null") { value ->
                onReveal(value?.takeIf { it != "null" }?.let { org.json.JSONTokener(it).nextValue() as? String })
            }
        } else Rating.entries.forEach { rating ->
            val word = when (rating) { Rating.AGAIN -> "Nochmal"; Rating.HARD -> "Schwer"; Rating.GOOD -> "Gut"; Rating.EASY -> "Einfach" }
            Key(word + "\n" + card.queued.nextTimes.getOrElse(rating.ease - 1) { "" }, c.sheet, c.text, Modifier.weight(1f)) { onAnswer(rating) }
        }
    }
}
