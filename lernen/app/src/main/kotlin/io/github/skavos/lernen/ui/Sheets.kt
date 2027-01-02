package io.github.skavos.lernen.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import io.github.skavos.lernen.Pictures
import io.github.skavos.lernen.anki.Field
import kotlinx.coroutines.launch

/** Comes up from below, leaves by pulling down, by "back" or by a tap beside it. */
@Composable
fun Sheet(onGone: () -> Unit, content: @Composable ColumnScope.(leave: (() -> Unit) -> Unit) -> Unit) {
    val c = LocalTones.current
    val scope = rememberCoroutineScope()
    val gone by rememberUpdatedState(onGone)
    var height by remember { mutableIntStateOf(0) }
    val down = remember { Animatable(1f) }
    val leave: (() -> Unit) -> Unit = { then -> scope.launch { down.animateTo(1f, tween(240, easing = easeOut)); gone(); then() } }
    LaunchedEffect(Unit) { down.animateTo(0f, tween(380, easing = easeOut)) }
    BackHandler { leave {} }
    Box(Modifier.fillMaxSize().imePadding()) {
        Box(
            Modifier.fillMaxSize().graphicsLayer { alpha = 1f - down.value }.background(Color.Black.copy(alpha = .38f))
                .semantics { contentDescription = "Schließen" }.clickable(null, null) { leave {} },
        )
        val drag = rememberDraggableState { scope.launch { down.snapTo((down.value + it / height.coerceAtLeast(1)).coerceIn(0f, 1f)) } }
        Column(
            Modifier.align(Alignment.BottomCenter).statusBarsPadding().padding(top = 24.dp).fillMaxWidth()
                .onSizeChanged { height = it.height }.graphicsLayer { translationY = down.value * size.height }
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)).background(if (c.night) c.sheet else c.ground)
                .clickable(null, null) {}
                .draggable(drag, Orientation.Vertical, onDragStopped = { speed ->
                    if (down.value > .3f || speed > 1200) leave {} else scope.launch { down.animateTo(0f, tween(240, easing = easeOut)) }
                })
                .navigationBarsPadding().padding(16.dp, 10.dp, 16.dp, 18.dp),
        ) {
            Box(Modifier.align(Alignment.CenterHorizontally).padding(bottom = 14.dp).size(36.dp, 5.dp).background(c.line, CircleShape))
            content(leave)
        }
    }
}

@Composable
fun Group(content: @Composable ColumnScope.() -> Unit) = LocalTones.current.let { c ->
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(if (c.night) c.fill else c.sheet), content = content)
}

@Composable
fun GroupRow(text: String, value: String? = null, first: Boolean = false, onClick: () -> Unit) = LocalTones.current.let { c ->
    if (!first) Box(Modifier.padding(horizontal = 18.dp).fillMaxWidth().height(.6.dp).background(c.line))
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).heightIn(min = 58.dp).padding(18.dp, 12.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Words(text, modifier = Modifier.weight(1f))
        if (value != null) Words(value, color = c.quiet)
    }
}

@Composable
fun CardSheet(onGone: () -> Unit, onEdit: () -> Unit, onTomorrow: () -> Unit, onNever: () -> Unit) = Sheet(onGone) { leave ->
    Group {
        GroupRow("Karte bearbeiten", first = true) { leave(onEdit) }
        GroupRow("Erst morgen wieder zeigen") { leave(onTomorrow) }
        GroupRow("Nicht mehr zeigen") { leave(onNever) }
    }
}

@Composable
fun SettingsSheet(pictures: Pictures, onGone: () -> Unit, onPictures: () -> Unit, onSync: () -> Unit, onAnkiDroid: () -> Unit) = Sheet(onGone) { leave ->
    val c = LocalTones.current
    Words("Einstellungen", Type.heading, modifier = Modifier.padding(4.dp, 0.dp, 4.dp, 14.dp))
    Group {
        GroupRow("Abgleichen", first = true) { leave(onSync) }
        GroupRow("AnkiDroid öffnen") { leave(onAnkiDroid) }
        if (pictures != Pictures.LOCKED) GroupRow("Bilder und Töne", if (pictures == Pictures.OPEN) "freigegeben" else "freigeben") { leave(onPictures) }
    }
    if (pictures == Pictures.LOCKED) Words(
        "AnkiDroid aus dem Play Store gibt Bilder und Töne nicht weiter. Tippe auf der Karte darauf, dann öffnet sie sich in AnkiDroid.",
        Type.small, c.quiet, Modifier.padding(4.dp, 14.dp),
    )
}

@Composable
fun EditSheet(fields: List<Field>, onKeep: (List<String>) -> Unit, onSave: (List<String>) -> Unit) {
    val c = LocalTones.current
    val texts = fields.mapIndexed { i, field -> key(i) { rememberTextFieldState(field.value) } }
    fun typed() = texts.map { it.text.toString() }
    var saved by remember { mutableStateOf(false) }
    Sheet({ if (!saved) onKeep(typed()) }) { leave ->
        Words("Karte bearbeiten", Type.heading, modifier = Modifier.padding(4.dp, 0.dp, 4.dp, 6.dp))
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) {
            fields.forEachIndexed { i, field ->
                Words(field.name, Type.small, c.quiet, Modifier.padding(6.dp, 10.dp, 6.dp, 6.dp))
                BasicTextField(
                    texts[i],
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(if (c.night) c.fill else c.sheet).heightIn(min = 54.dp)
                        .padding(16.dp, 14.dp).semantics { contentDescription = field.name },
                    textStyle = Type.body.copy(color = c.ink), cursorBrush = SolidColor(c.ink),
                )
            }
        }
        MainKey("Sichern", Modifier.fillMaxWidth().padding(top = 16.dp)) { saved = true; leave { onSave(typed()) } }
    }
}
