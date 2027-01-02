package io.github.skavos.lernen

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import io.github.skavos.lernen.ui.Tones
import org.junit.Assert.assertTrue
import org.junit.Test

class ContrastTest {
    private fun ratio(a: Color, b: Color) = listOf(a.luminance(), b.luminance()).sorted().let { (low, high) -> (high + .05f) / (low + .05f) }

    private fun atLeast(wanted: Double, what: String, a: Color, b: Color) = assertTrue("$what ${ratio(a, b)}", ratio(a, b) >= wanted)

    @Test
    fun `text is readable on every ground`() = listOf(Tones.day, Tones.dark).forEach { c ->
        for ((name, ground) in listOf("ground" to c.ground, "sheet" to c.sheet, "fill" to c.fill)) {
            atLeast(7.0, "ink on $name, night ${c.night}", c.ink, ground)
            atLeast(4.5, "quiet on $name, night ${c.night}", c.quiet, ground)
        }
    }

    @Test
    fun `white words on every subject, and its line on the page`() = Tones.subjects.indices.forEach { i ->
        atLeast(4.5, "subject $i", Color.White, Tones.subjects[i])
        for (c in listOf(Tones.day, Tones.dark)) atLeast(3.0, "line $i, night ${c.night}", c.glow(i), c.ground)
    }
}
