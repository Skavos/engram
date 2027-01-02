package io.github.skavos.lernen.ui

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import io.github.skavos.lernen.R

/** All colours of the app. Everything coloured is a subject, everything else is black, white or grey. */
@Immutable
class Tones(val night: Boolean, val ground: Color, val sheet: Color, val ink: Color, val quiet: Color, val line: Color, val fill: Color) {
    fun subject(tone: Int) = subjects[tone.mod(subjects.size)]

    /** On black, dots and lines need a lighter version of the same colour. */
    fun glow(tone: Int) = subject(tone).let { if (night) androidx.compose.ui.graphics.lerp(it, Color.White, .28f) else it }

    /** The soft stroke behind a filled gap. */
    fun mark(tone: Int) = subject(tone).let { "rgba(${(it.red * 255).toInt()},${(it.green * 255).toInt()},${(it.blue * 255).toInt()},${if (night) ".62" else ".3"})" }

    companion object {
        val day = Tones(false, Color(0xFFEDEDF1), Color.White, Color.Black, Color(0xFF5A5A60), Color(0xFFC9C9CE), Color(0xFFDFDFE5))
        val dark = Tones(true, Color.Black, Color(0xFF1C1C1E), Color.White, Color(0xFFA9A9B0), Color(0xFF3A3A3E), Color(0xFF2C2C2F))

        /** White words on each of them stay above 4.5 to 1 (test). Neighbours are easy to tell apart. */
        val subjects = listOf(
            Color(0xFFC2410C), Color(0xFF1D4ED8), Color(0xFF0F766E), Color(0xFFA16207), Color(0xFFBE185D), Color(0xFF475569), Color(0xFF4D7C0F), Color(0xFF0E7490),
        )
    }
}

val LocalTones = staticCompositionLocalOf { Tones.day }

@OptIn(ExperimentalTextApi::class)
private val inter = FontFamily(
    listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold).map {
        Font(R.font.inter, it, variationSettings = FontVariation.Settings(FontVariation.weight(it.weight), FontVariation.Setting("opsz", 20f)))
    },
)

private fun type(size: Int, line: Float, weight: FontWeight, spacing: Float) = TextStyle(
    fontFamily = inter, fontSize = size.sp, lineHeight = line.em, fontWeight = weight, letterSpacing = spacing.em, fontFeatureSettings = "tnum",
)

object Type {
    val title = type(34, 1.14f, FontWeight.Bold, -.025f)
    val question = type(27, 1.22f, FontWeight.SemiBold, -.025f).copy(lineBreak = LineBreak.Heading)
    val heading = type(22, 1.22f, FontWeight.Bold, -.02f)
    val name = type(19, 1.25f, FontWeight.SemiBold, -.02f)
    val key = type(17, 1.25f, FontWeight.SemiBold, -.012f)
    val body = type(17, 1.38f, FontWeight.Normal, -.012f)
    val small = type(15, 1.36f, FontWeight.Normal, -.008f)
    val tab = type(12, 1.25f, FontWeight.Medium, 0f)
}

val easeOut = CubicBezierEasing(.32f, .72f, 0f, 1f)

@Composable
fun Words(
    text: String,
    style: TextStyle = Type.body,
    color: Color = LocalTones.current.ink,
    modifier: Modifier = Modifier,
    align: TextAlign = TextAlign.Start,
    maxLines: Int = Int.MAX_VALUE,
) = BasicText(text, modifier, style.copy(color = color, textAlign = align), overflow = TextOverflow.Ellipsis, maxLines = maxLines)

/** Whatever can be tapped gives way under the finger at once. */
fun Modifier.press(enabled: Boolean = true, role: Role = Role.Button, onClick: () -> Unit) = composed {
    val touch = remember { MutableInteractionSource() }
    val down by touch.collectIsPressedAsState()
    val size by animateFloatAsState(if (down) .965f else 1f, if (down) tween(70) else spring(.62f, 520f), label = "press")
    graphicsLayer { scaleX = size; scaleY = size }.clickable(touch, null, enabled, role = role, onClick = onClick)
}

/** The one filled action of a page. */
@Composable
fun MainKey(text: String, modifier: Modifier = Modifier, onClick: () -> Unit) = LocalTones.current.let { c ->
    Box(modifier.press(onClick = onClick).background(c.ink, CircleShape).heightIn(min = 58.dp).padding(20.dp, 8.dp), Alignment.Center) {
        Words(text, Type.key, c.ground.let { if (c.night) Color.Black else Color.White }, align = TextAlign.Center)
    }
}

/** An equal among equals: the two answers, the way out. */
@Composable
fun QuietKey(text: String, modifier: Modifier = Modifier, fill: Color = LocalTones.current.sheet, onClick: () -> Unit) =
    Box(modifier.press(onClick = onClick).background(fill, RoundedCornerShape(20.dp)).heightIn(min = 58.dp).padding(8.dp), Alignment.Center) {
        Words(text, Type.key, align = TextAlign.Center)
    }

@Composable
fun RoundKey(sign: Sign, label: String, modifier: Modifier = Modifier, big: Boolean = false, onClick: () -> Unit) =
    Box(modifier.press(onClick = onClick).size(if (big) 58.dp else 44.dp).background(LocalTones.current.fill, CircleShape).semantics { contentDescription = label }, Alignment.Center) {
        Icon(sign)
    }

enum class Sign(val path: String, val width: Float = 2f) {
    CLOSE("M6 6L18 18M18 6L6 18"),
    MORE("M5 12L5.01 12M12 12L12.01 12M19 12L19.01 12", 3.4f),
    UNDO("M9 14L4 9L9 4M4 9L14 9C17.3 9 20 11.7 20 15C20 18.3 17.3 21 14 21L11 21"),
    SETTINGS("M4 7L14 7M18 7L20 7M4 17L6 17M10 17L20 17M18 7A2 2 0 1 1 14 7A2 2 0 1 1 18 7M10 17A2 2 0 1 1 6 17A2 2 0 1 1 10 17"),
    TODAY("M4.5 9L4.5 17A3 3 0 0 0 7.5 20L16.5 20A3 3 0 0 0 19.5 17L19.5 9A3 3 0 0 0 16.5 6L7.5 6A3 3 0 0 0 4.5 9M7 2.8L17 2.8"),
    KNOWLEDGE("M5 5L5.01 5M12 5L12.01 5M19 5L19.01 5M5 12L5.01 12M12 12L12.01 12M19 12L19.01 12M5 19L5.01 19M12 19L12.01 19", 4f),
}

@Composable
fun Icon(sign: Sign, color: Color = LocalTones.current.ink) {
    val path = remember(sign) { PathParser().parsePathString(sign.path).toPath() }
    Box(
        Modifier.size(22.dp).drawBehind {
            scale(size.width / 24f, androidx.compose.ui.geometry.Offset.Zero) {
                drawPath(path, color, style = Stroke(sign.width, cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        },
    )
}

val pagePadding = PaddingValues(horizontal = 16.dp)
