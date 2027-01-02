package io.github.skavos.lernen

import io.github.skavos.lernen.card.CardText
import io.github.skavos.lernen.study.Knowledge
import io.github.skavos.lernen.study.Pace
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CardTextTest {
    private val basic = ".card {\n    font-family: arial;\n    font-size: 20px;\n    line-height: 1.5;\n    text-align: center;\n    color: black;\n    background-color: white;\n}\n"
    private val cloze = "$basic.cloze {\n    font-weight: bold;\n    color: blue;\n}\n.nightMode .cloze {\n    color: lightblue;\n}\n"

    @Test
    fun `Anki's own styles are plain, old and new`() {
        assertTrue(CardText.isPlain(basic))
        assertTrue(CardText.isPlain(cloze))
        assertTrue(CardText.isPlain(basic.replace("    line-height: 1.5;\n", "")))
        assertTrue(CardText.isPlain("#image-occlusion-canvas {\n --active-shape-color: #ff8e8e;\n}\n$basic"))
    }

    @Test
    fun `anything changed by hand stays as it is`() {
        assertFalse(CardText.isPlain(basic.replace("20px", "28px")))
        assertFalse(CardText.isPlain(basic.replace("arial", "Georgia")))
        assertFalse(CardText.isPlain(basic.replace("white", "#fffbe8")))
        assertFalse(CardText.isPlain("$basic.merk { border: 2px solid red }"))
        assertFalse(CardText.isPlain("@import url('_x.css');\n$basic"))
        assertFalse(CardText.isPlain("$basic b { color: red }"))
        assertFalse(CardText.isPlain(""))
    }

    @Test
    fun `the preview is what one would read aloud`() {
        assertEquals("Was ist das? Eine Übung & mehr", CardText.preview("<style>.x{}</style><div>Was ist&nbsp;das?</div>Eine <b>&Uuml;bung</b> &amp; mehr[sound:a.mp3]"))
        assertEquals("Das Auge sendet an die [...].", CardText.preview("Das Auge sendet an die <span class=\"cloze\">[...]</span>."))
        assertEquals("Was ist [Formel]?", CardText.preview("""Was ist \(x^2\)?"""))
        assertEquals("Was heißt n > 0 für a+b?", CardText.preview("""Was heißt \(n &gt; 0\) für \(a+b\)?"""))
        assertNull(CardText.preview("""\[\int_0^1 x\,dx\]"""))
        assertNull(CardText.preview("""<img src="a.png">"""))
        assertNull(CardText.preview("""<div id="image-occlusion-container"><img src="a.png"></div><script>draw()</script>"""))
    }

    @Test
    fun `editing keeps lines and every other mark`() {
        val value = "Erste<br>Zweite <b>fett</b><br/>Dritte"
        assertEquals("Erste\nZweite <b>fett</b>\nDritte", CardText.toEdit(value))
        assertEquals("Erste<br>Zweite <b>fett</b><br>Dritte", CardText.fromEdit(CardText.toEdit(value)))
    }

    @Test
    fun `deck names with special letters are searched literally`() =
        assertEquals("\"deck:A\\_b \\\"c\\\" \\*::d\"", Knowledge.deckSearch("A_b \"c\" *::d"))

    @Test
    fun `time is only estimated from enough own cards`() {
        assertNull(Pace().minutes(50))
        assertNull(Pace(60_000, 19).minutes(50))
        // 20 cards in 4 minutes are 12 seconds each, 50 cards take 10 minutes.
        assertEquals(10, Pace(240_000, 20).minutes(50))
        assertEquals(1, Pace(240_000, 20).minutes(1))
        assertEquals("a phone left lying counts 90 seconds", 90_000L, Pace().plus(3_600_000, 1).millis)
    }
}
