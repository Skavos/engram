package io.github.skavos.lernen.card

import org.json.JSONObject

/** Prepares what AnkiDroid rendered for the card page (assets/card/card.html). */
object CardHtml {
    private val sound = Regex("""\[sound:(.+?)]""")
    private val typed = Regex("""\[\[type:(?:cloze:|nc:)?(.+?)]]""")

    fun sounds(html: String): List<String> = sound.findAll(html).map { it.groupValues[1] }.distinct().toList()

    /** The field whose content should be typed, if the template asks for it. */
    fun typedField(html: String): String? = typed.find(html)?.groupValues?.get(1)

    fun question(html: String): String =
        withSounds(html).let { typed.replace(it) { """<input id="typeans" autocomplete="off" autocapitalize="off" spellcheck="false">""" } }

    fun answer(html: String, expected: String?, given: String?): String =
        withSounds(html).let { page ->
            typed.replace(page) {
                val right = expected.orEmpty()
                val same = given != null && given.trim() == plain(right).trim()
                val mine = if (given.isNullOrBlank() || same) "" else """<div class="typed-wrong">${escape(given)}</div>"""
                """$mine<div class="${if (same) "typed-right" else "typed-answer"}">$right</div>"""
            }
        }

    /** The call that puts one side on the page. */
    fun call(html: String, css: String, ord: Int, night: Boolean, answer: Boolean): String =
        "show(${JSONObject.quote(html)},${JSONObject.quote(css)},$ord,$night,$answer)"

    private fun withSounds(html: String) = sound.replace(html) {
        """<a class="replay" href="ton:${escape(it.groupValues[1])}" aria-label="Ton abspielen"></a>"""
    }

    private fun plain(html: String) = html.replace(Regex("<[^>]+>"), "").replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")

    private fun escape(text: String) = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
}
