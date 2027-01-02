package io.github.skavos.lernen.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import io.github.skavos.lernen.Study
import io.github.skavos.lernen.study.Knowledge
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.pow

private fun number(n: Int): String = NumberFormat.getIntegerInstance(Locale.GERMAN).format(n)

/** [name] and [tone] by deck id. */
@Composable
fun KnowledgePage(fields: List<Knowledge>?, name: (Long) -> String, tone: (Long) -> Int, modifier: Modifier) =
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(pagePadding)) {
        val c = LocalTones.current
        Words("Wissen", Type.title, modifier = Modifier.padding(4.dp, 10.dp, 4.dp, 4.dp))
        Appear(fields != null) {
            val all = fields.orEmpty()
            Words(
                "Von ${number(all.sumOf { it.total })} Karten weißt du gerade etwa ${number(all.sumOf { it.known })}. Je blasser, desto eher vergessen.",
                color = c.quiet, modifier = Modifier.padding(4.dp, 0.dp, 4.dp, 8.dp),
            )
            all.forEach { field ->
                Column(Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.sheet).padding(18.dp)) {
                    Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                        Words(name(field.deck), Type.name, modifier = Modifier.weight(1f))
                        Words("${number(field.known)} von ${number(field.total)}", Type.small, c.quiet)
                    }
                    Dots(listOf(c.glow(tone(field.deck)) to field.levels))
                }
            }
        }
    }

@Composable
private fun Appear(visible: Boolean, content: @Composable ColumnScope.() -> Unit) =
    AnimatedVisibility(visible, enter = fadeIn(tween(300))) { Column(content = content) }

/** One dot for every card. Its strength is how likely the card is known at this moment. */
@Composable
private fun Dots(groups: List<Pair<Color, FloatArray>>) {
    val c = LocalTones.current
    val count = groups.sumOf { it.second.size }
    fun rows(columns: Int) = groups.sumOf { ceil(it.second.size / columns.toDouble()) }.toFloat()
    fun Density.step() = when { count > 4000 -> 4.4.dp; count > 1200 -> 5.8.dp; else -> 7.6.dp }.toPx()
    Layout(
        {},
        Modifier.fillMaxWidth().drawBehind {
            val step = step()
            val dot = step * .7f
            val columns = ((size.width + step - dot) / step).toInt().coerceAtLeast(1)
            var top = 0f
            groups.forEach { (color, levels) ->
                levels.forEachIndexed { i, level ->
                    // Squared, because between 80 and 100 percent lies all that matters.
                    val ink = lerp(c.sheet, color, .14f + .86f * level.pow(2.2f))
                    drawRoundRect(ink, Offset(i % columns * step, top + i / columns * step), Size(dot, dot), CornerRadius(dot * .3f))
                }
                top += (ceil(levels.size / columns.toFloat()) + 1) * step
            }
        }.semantics { contentDescription = "Ein Punkt je Karte" },
    ) { _, room ->
        val step = step()
        val columns = ((room.maxWidth + step * .3f) / step).toInt().coerceAtLeast(1)
        layout(room.maxWidth, ceil((rows(columns) + groups.size - 1) * step).toInt()) {}
    }
}

@Composable
fun DonePage(study: Study, fields: List<Knowledge>?, onUndo: () -> Unit, onSync: () -> Unit, onClose: () -> Unit, modifier: Modifier = Modifier) =
    Column(modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(16.dp, 6.dp, 16.dp, 12.dp)) {
        val c = LocalTones.current
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(4.dp), Arrangement.Center) {
            Words("Für heute fertig", Type.title)
            if (study.answered > 0) {
                val time = Math.round(study.millis / 60_000.0).toInt().coerceAtLeast(1)
                Words("${if (study.answered == 1) "1 Antwort" else "${study.answered} Antworten"} in ${minutes(time)}", color = c.quiet, modifier = Modifier.padding(top = 8.dp))
            }
            if (study.later > 0) Words(
                if (study.later == 1) "Eine Karte kommt nachher noch einmal." else "${study.later} Karten kommen nachher noch einmal.",
                color = c.quiet, modifier = Modifier.padding(top = 2.dp),
            )
            val today = fields?.filter { it.deck in study.subjects }
            Appear(!today.isNullOrEmpty()) {
                val shown = today.orEmpty()
                Box(Modifier.padding(top = 30.dp, bottom = 14.dp)) { Dots(shown.map { c.glow(study.subjects.getValue(it.deck).tone) to it.levels }) }
                Words("Du weißt gerade etwa ${number(shown.sumOf { it.known })} von ${number(shown.sumOf { it.total })} Karten.")
            }
        }
        Box(Modifier.padding(bottom = 4.dp).fillMaxWidth().press(onClick = onSync).padding(14.dp), Alignment.Center) { Words("Abgleichen", Type.key) }
        // Same place as while studying. The last answer's second tap must not close the page.
        val since = remember { System.currentTimeMillis() }
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
            if (study.canUndo) RoundKey(Sign.UNDO, "Letzte Antwort zurücknehmen", big = true, onClick = onUndo)
            MainKey("Fertig", Modifier.weight(1f)) { if (System.currentTimeMillis() - since > 600) onClose() }
        }
    }
