package io.github.skavos.lernen.ui

import android.content.Context
import android.view.ViewGroup
import android.webkit.WebView
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.zIndex
import io.github.skavos.lernen.Pictures
import io.github.skavos.lernen.Share
import io.github.skavos.lernen.Study
import io.github.skavos.lernen.Subject
import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.card.CardHtml
import io.github.skavos.lernen.card.CardView
import io.github.skavos.lernen.card.MediaFolder
import io.github.skavos.lernen.study.ShownCard
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Two sheets that take turns, so the next card already lies there when the first one goes. */
class CardPages(context: Context, media: MediaFolder, onSound: (String) -> Unit, onAnkiDroid: () -> Unit, onLost: () -> Unit) {
    val sheets = List(2) { Sheet(CardView(context, media, onSound, onAnkiDroid, onLost)) }
    var front by mutableIntStateOf(0)
    var top by mutableIntStateOf(0)

    class Sheet(val view: CardView) {
        var card by mutableStateOf<ShownCard?>(null)
        private var side: List<Any?>? = null

        /** Whether the app may read AnkiDroid's pictures. Decides what stands in for a missing one. */
        var pictures = Pictures.OPEN

        /** 0 lies in its place, 1 has gone up and away. */
        val away = Animatable(0f)
        val rise = Animatable(1f)

        fun clear() {
            card = null
            side = null
        }

        /** False if exactly this lies there already. */
        fun put(card: ShownCard, revealed: Boolean, typed: String?, tones: Tones, tone: Int): Boolean {
            this.card = card
            val now = listOf(card.ref, card.state.reps, card.content, pictures, tones.night, revealed)
            if (now == side) return false
            val turned = side?.let { it.dropLast(1) == now.dropLast(1) } == true
            side = now
            val content = card.content
            val html = if (revealed) CardHtml.answer(content.answer, CardHtml.typedField(content.answer)?.let(content.fields::get), typed)
            else CardHtml.question(content.question)
            view.show(CardHtml.call(html, content.css, card.ref.ord, tones.night, revealed, tones.mark(tone), turned, if (pictures == Pictures.ASK) "Bilder freigeben" else "Bild in AnkiDroid ansehen"))
            return true
        }
    }

    /** A new start must not begin with the last card of the one before. */
    fun clear() = sheets.forEach { it.clear() }

    fun destroy() = sheets.forEach { it.view.destroy() }
}

private fun ShownCard.looksLike(other: ShownCard?) = other != null && ref == other.ref && state.reps == other.state.reps && content == other.content

private const val MOVE = 420

/** Both keys lie in the same place. A second tap of the same finger must neither rate nor reveal. */
private const val CALM = 350L

@Composable
fun StudyPage(
    study: Study,
    pages: CardPages,
    pictures: Pictures,
    from: Rect?,
    onReveal: (String?) -> Unit,
    onAct: (Act) -> Unit,
    onUndo: () -> Unit,
    onMore: () -> Unit,
    onClose: () -> Unit,
    onSound: (String) -> Unit,
    modifier: Modifier = Modifier,
) = Column(modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding().padding(16.dp, 6.dp, 16.dp, 12.dp)) {
    val c = LocalTones.current
    val haptics = LocalHapticFeedback.current
    val card = study.card ?: return@Column
    val subject = study.subjects[card.deck]
    val tone = subject?.tone ?: 0
    val arrive = remember { Animatable(0f) }
    LaunchedEffect(Unit) { arrive.animateTo(1f, tween(480, easing = easeOut)) }

    Row(Modifier.fillMaxWidth().graphicsLayer { alpha = arrive.value }, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        RoundKey(Sign.CLOSE, "Aufhören", onClick = onClose)
        ProgressLine(study.shares, Modifier.weight(1f))
        RoundKey(Sign.MORE, "Mehr zu dieser Karte", onClick = onMore)
    }

    pages.sheets.forEach { it.pictures = pictures }

    LaunchedEffect(pages, card) {
        val old = pages.sheets[pages.front]
        if (old.card == null) {
            old.away.snapTo(0f)
            old.rise.snapTo(1f)
            pages.top = pages.front
        }
        if (old.card == null || card.looksLike(old.card)) return@LaunchedEffect
        val fresh = pages.sheets[1 - pages.front]
        val changed = fresh.put(card, study.revealed, study.typed, c, tone)
        pages.front = 1 - pages.front
        // Until the new page is drawn, the old one lies on top. Otherwise a wrong card would flash up.
        pages.top = 1 - pages.front
        if (changed) fresh.view.drawn()
        coroutineScope {
            if (study.back) {
                fresh.rise.snapTo(1f)
                if (fresh.away.value == 0f) fresh.away.snapTo(1f)
                pages.top = pages.front
                launch { fresh.away.animateTo(0f, tween(MOVE, easing = easeOut)) }
            } else {
                fresh.away.snapTo(0f)
                fresh.rise.snapTo(0f)
                launch { fresh.rise.animateTo(1f, tween(MOVE, easing = easeOut)) }
                launch { old.away.animateTo(1f, tween(MOVE, easing = easeOut)) }
            }
        }
        pages.top = pages.front
    }
    LaunchedEffect(pages, card, study.revealed, c, pictures) { pages.sheets[pages.front].put(card, study.revealed, study.typed, c, tone) }
    LaunchedEffect(pages, study.ahead, pages.front) {
        val next = study.ahead ?: return@LaunchedEffect
        delay(MOVE + 60L)
        val hidden = pages.sheets[1 - pages.front]
        if (!next.looksLike(hidden.card)) hidden.put(next, false, null, c, study.subjects[next.deck]?.tone ?: 0)
    }
    LaunchedEffect(card, study.revealed) {
        val heard = if (study.revealed) CardHtml.sounds(card.content.question) else emptyList()
        CardHtml.sounds(if (study.revealed) card.content.answer else card.content.question).firstOrNull { it !in heard }?.let(onSound)
    }

    var place by remember { mutableStateOf<Rect?>(null) }
    val left = study.shares.sumOf { it.left }
    Box(Modifier.weight(1f).fillMaxWidth().padding(top = 12.dp, bottom = 26.dp).onGloballyPositioned { place = it.boundsInRoot() }) {
        // The edges below are the cards that still wait.
        if (left > 2) Edge(13, 24, .8f, Modifier.graphicsLayer { alpha = arrive.value })
        if (left > 1) Edge(7, 12, .4f, Modifier.graphicsLayer { alpha = arrive.value })
        pages.sheets.forEachIndexed { i, sheet ->
            if (sheet.card == null && i != pages.front) return@forEachIndexed
            val its = (sheet.card ?: card).let { study.subjects[it.deck] } ?: subject
            CardSheetFace(
                sheet, its,
                Modifier.zIndex(if (i == pages.top) 1f else 0f).graphicsLayer {
                    val away = sheet.away.value
                    val rise = sheet.rise.value
                    val start = from?.let { f -> place?.let { f.top - it.top } } ?: 60f
                    translationY = -(size.height + (place?.top ?: 0f) + 48.dp.toPx()) * away + (1f - rise) * 7.dp.toPx() + (1f - arrive.value) * start
                    rotationZ = -1.5f * away
                    (.94f + .06f * rise).let { scaleX = it; scaleY = it }
                    transformOrigin = TransformOrigin(.5f, 1f)
                    alpha = if (from == null) arrive.value else 1f
                },
            ) { if (from != null) Box(Modifier.fillMaxSize().graphicsLayer { alpha = 1f - arrive.value }.background(c.subject(tone))) }
        }
    }

    if (study.refused) Words("AnkiDroid hat diese Antwort nicht angenommen. Bitte antworte noch einmal.", Type.small, modifier = Modifier.padding(4.dp, 0.dp, 4.dp, 12.dp))
    val cardSince = remember(card) { System.currentTimeMillis() }
    var shownSince by remember { mutableLongStateOf(0L) }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 58.dp).graphicsLayer { alpha = arrive.value; translationY = (1f - arrive.value) * 24.dp.toPx() },
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        if (study.revealed) {
            val rate = { act: Act ->
                if (System.currentTimeMillis() - shownSince > CALM) {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onAct(act)
                }
            }
            QuietKey("Nochmal", Modifier.weight(1f)) { rate(Act.AGAIN) }
            QuietKey("Gut", Modifier.weight(1f)) { rate(Act.GOOD) }
        } else {
            // Right where the thumb is when a slip is noticed. Gone once the next answer is open.
            if (study.canUndo) RoundKey(Sign.UNDO, "Letzte Antwort zurücknehmen", big = true, onClick = onUndo)
            MainKey("Antwort zeigen", Modifier.weight(1f)) {
                if (System.currentTimeMillis() - cardSince < CALM) return@MainKey
                shownSince = System.currentTimeMillis()
                pages.sheets[pages.front].view.evaluateJavascript("(document.getElementById('typeans')||{}).value||null") { value ->
                    onReveal(value?.takeIf { it != "null" }?.let { org.json.JSONTokener(it).nextValue() as? String })
                }
            }
        }
    }
}

@Composable
private fun Edge(below: Int, inset: Int, shade: Float, modifier: Modifier) = LocalTones.current.let { c ->
    Box(modifier.fillMaxSize().padding(horizontal = inset.dp), Alignment.BottomCenter) {
        Box(
            Modifier.fillMaxWidth().height(40.dp).graphicsLayer { translationY = below.dp.toPx() }
                .background(androidx.compose.ui.graphics.lerp(if (c.night) c.fill else c.sheet, if (c.night) c.ground else c.line, shade), RoundedCornerShape(24.dp)),
        )
    }
}

@Composable
private fun CardSheetFace(sheet: CardPages.Sheet, subject: Subject?, modifier: Modifier, over: @Composable () -> Unit) = LocalTones.current.let { c ->
    Box(modifier.fillMaxSize().clip(RoundedCornerShape(26.dp)).background(c.sheet)) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxWidth().background(c.subject(subject?.tone ?: 0)).heightIn(min = 52.dp).padding(24.dp, 10.dp), Alignment.CenterStart) {
                Words(subject?.name.orEmpty(), Type.key, Color.White, maxLines = 1)
            }
            AndroidView({ (sheet.view.parent as? ViewGroup)?.removeView(sheet.view); sheet.view as WebView }, Modifier.weight(1f).fillMaxWidth())
        }
        over()
    }
}

/** The whole day in one line. Each subject has its part in its own colour, so the line also tells what follows. */
@Composable
fun ProgressLine(shares: List<Share>, modifier: Modifier) = LocalTones.current.let { c ->
    val all = shares.sumOf { it.start }.coerceAtLeast(1)
    val done = shares.map { share -> animateFloatAsState(1f - share.left / share.start.coerceAtLeast(1).toFloat(), tween(520, easing = easeOut), label = "line") }
    Canvas(
        modifier.height(5.dp).semantics {
            contentDescription = "Fortschritt"
            progressBarRangeInfo = ProgressBarRangeInfo(1f - shares.sumOf { it.left } / all.toFloat(), 0f..1f)
        },
    ) {
        val gap = 4.dp.toPx()
        val smallest = size.height * 2
        val room = size.width - gap * (shares.size - 1) - smallest * shares.size
        var x = 0f
        shares.forEachIndexed { i, share ->
            val width = smallest + room * share.start / all
            val round = CornerRadius(size.height / 2)
            drawRoundRect(c.fill, Offset(x, 0f), Size(width, size.height), round)
            if (done[i].value > 0f) drawRoundRect(c.glow(share.tone), Offset(x, 0f), Size((width * done[i].value).coerceAtLeast(size.height), size.height), round)
            x += width + gap
        }
    }
}
