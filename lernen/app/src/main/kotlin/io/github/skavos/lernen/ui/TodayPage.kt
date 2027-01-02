package io.github.skavos.lernen.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import io.github.skavos.lernen.Subject
import io.github.skavos.lernen.Today

fun cards(n: Int) = if (n == 1) "1 Karte" else "$n Karten"
fun minutes(n: Int) = if (n == 1) "1 Minute" else "$n Minuten"

/**
 * The stack: the subject in front comes first, the ones behind it follow in this order. So one
 * start is enough for everything, and a tap on another subject puts it in front.
 */
@Composable
fun TodayPage(today: Today, onFront: (Subject) -> Unit, onStart: (Rect?) -> Unit, onSettings: () -> Unit, modifier: Modifier) =
    Column(modifier.fillMaxSize().padding(pagePadding)) {
        val c = LocalTones.current
        var front by remember { mutableStateOf<Rect?>(null) }
        Row(Modifier.fillMaxWidth().padding(4.dp, 10.dp, 0.dp, 14.dp), Arrangement.spacedBy(12.dp), Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Words(if (today.left > 0) "Heute" else "Für heute fertig", Type.title)
                subtitle(today)?.let { Words(it, color = c.quiet, modifier = Modifier.padding(top = 2.dp)) }
            }
            RoundKey(Sign.SETTINGS, "Einstellungen", onClick = onSettings)
        }
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().clip(RoundedCornerShape(24.dp))) {
            Stack(today, maxHeight, onFront, { onStart(front) }) { front = it }
        }
        // Says what begins and how much it is: the sum of all subjects above.
        if (today.left > 0) MainKey("${cards(today.left)} lernen", Modifier.fillMaxWidth().padding(top = 12.dp)) { onStart(front) }
    }

private fun subtitle(today: Today) = when {
    today.left > 0 -> listOfNotNull(
        today.open.size.takeIf { it > 1 }?.let { "$it Fächer" }, today.minutes?.let { "etwa ${minutes(it)}" },
    ).joinToString(", ").ifEmpty { null }
    today.later == 1 -> "Eine Karte kommt nachher noch einmal."
    today.later > 1 -> "${today.later} Karten kommen nachher noch einmal."
    today.tomorrow > 0 -> "Morgen sind es etwa ${cards(today.tomorrow)}."
    else -> null
}

private val OVERLAP = 26.dp

@Composable
private fun Stack(today: Today, room: Dp, onFront: (Subject) -> Unit, onStart: () -> Unit, onPlaced: (Rect) -> Unit) =
    Column(Modifier.verticalScroll(rememberScrollState()).fillMaxWidth()) {
        // Everything grows with the letters, so a name is never cut off.
        val letters = with(LocalDensity.current) { 24.sp.toDp() }
        val row = max(56.dp, letters + 28.dp)
        val under = if (today.done.isEmpty()) 0.dp else row * today.done.size + GAP
        val closed = today.open.size - 1
        if (closed >= 0) {
            val enough = letters * 5 + 60.dp
            // Many subjects move closer together before the one in front has to give up its question.
            val head = if (closed == 0) 62.dp else ((room - under - enough) / (closed + 1)).coerceIn(max(46.dp, letters + 20.dp), max(62.dp, letters + 32.dp))
            val tall = (room - under - head * closed).coerceIn(enough, 480.dp)
            Box(Modifier.fillMaxWidth().height(head * closed + tall)) {
                (today.open.drop(1).reversed() + today.open.take(1)).forEachIndexed { i, subject ->
                    key(subject.id) {
                        val open = i == closed
                        val at by animateDpAsState(head * i, tween(460, easing = easeOut), label = "place")
                        val size by animateDpAsState(if (open) tall else head + OVERLAP, tween(460, easing = easeOut), label = "height")
                        Pass(
                            subject, open, today.preview.takeIf { open }, head,
                            Modifier.zIndex(i.toFloat()).offset(y = at).height(size)
                                .then(if (open) Modifier.onGloballyPositioned { onPlaced(it.boundsInRoot()) } else Modifier)
                                .press { if (open) onStart() else onFront(subject) }
                                .clip(RoundedCornerShape(24.dp)).background(LocalTones.current.subject(subject.tone)),
                        )
                    }
                }
            }
        }
        if (today.done.isNotEmpty()) Column(
            Modifier.padding(top = if (closed >= 0) GAP else 0.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(LocalTones.current.sheet),
        ) { today.done.forEachIndexed { i, subject -> Done(subject, row, first = i == 0) } }
    }

private val GAP = 12.dp

@Composable
private fun Pass(subject: Subject, open: Boolean, preview: String?, head: Dp, modifier: Modifier) =
    Column(modifier.fillMaxWidth().padding(horizontal = 20.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = head), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
            Words(subject.name, Type.name, Color.White, Modifier.weight(1f), maxLines = 1)
            Words("${subject.left}", Type.body, Color.White)
        }
        if (open && preview != null) Words(preview, Type.question, Color.White, Modifier.weight(1f, fill = false).padding(top = 10.dp, bottom = 18.dp), maxLines = 7)
    }

@Composable
private fun Done(subject: Subject, height: Dp, first: Boolean) = LocalTones.current.let { c ->
    Box {
        Row(Modifier.fillMaxWidth().height(height).padding(horizontal = 20.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).background(c.glow(subject.tone), RoundedCornerShape(3.dp)))
            Words(subject.name, Type.body, modifier = Modifier.weight(1f), maxLines = 1)
            Words("fertig", Type.body, c.quiet)
        }
        if (!first) Box(Modifier.padding(start = 42.dp, end = 20.dp).fillMaxWidth().height(.6.dp).background(c.line))
    }
}
