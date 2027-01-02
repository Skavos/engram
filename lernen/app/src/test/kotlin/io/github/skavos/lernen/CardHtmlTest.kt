package io.github.skavos.lernen

import io.github.skavos.lernen.card.CardHtml
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CardHtmlTest {
    @Test
    fun `sounds are found once and get a button`() {
        val html = "Ton [sound:a b.mp3] und noch einmal [sound:a b.mp3]"
        assertEquals(listOf("a b.mp3"), CardHtml.sounds(html))
        assertFalse("[sound:" in CardHtml.question(html))
        assertTrue("""href="ton:a b.mp3"""" in CardHtml.question(html))
    }

    @Test
    fun `typed answers`() {
        assertEquals("Back", CardHtml.typedField("Hauptstadt? [[type:Back]]"))
        assertEquals("Text", CardHtml.typedField("[[type:cloze:Text]]"))
        assertNull(CardHtml.typedField("nichts"))
        assertTrue("""id="typeans"""" in CardHtml.question("[[type:Back]]"))
        assertEquals("""<div class="typed-right">Bern</div>""", CardHtml.answer("[[type:Back]]", "Bern", "Bern "))
        assertEquals("""<div class="typed-wrong">&lt;b&gt;</div><div class="typed-answer">Bern</div>""", CardHtml.answer("[[type:Back]]", "Bern", "<b>"))
        assertEquals("""<div class="typed-answer">Bern</div>""", CardHtml.answer("[[type:Back]]", "Bern", null))
    }

    @Test
    fun `dollar signs and backslashes of formulas survive`() {
        assertEquals("""\(a\$1\) <div class="typed-answer">\(x\$1\)</div>""", CardHtml.answer("""\(a\$1\) [[type:B]]""", """\(x\$1\)""", null))
    }
}
