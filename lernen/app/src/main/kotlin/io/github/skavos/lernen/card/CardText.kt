package io.github.skavos.lernen.card

/** Reads what AnkiDroid rendered: a short preview, and whether a card uses Anki's own plain look. */
object CardText {
    private val hidden = Regex("""(?is)<(style|script)\b.*?</\1>|<!--.*?-->|\[sound:[^]]*]|\[\[type:[^]]*]]""")
    private val breaks = Regex("""(?i)<(br|/p|/div|/li|hr|/h\d|/tr)\b[^>]*>""")
    private val tags = Regex("""<[^>]*>""")
    private val entity = Regex("""&(#x?[0-9a-fA-F]+|[a-zA-Z]+);""")
    private val names = mapOf(
        "nbsp" to " ", "amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "apos" to "'", "ndash" to "\u2013",
        "auml" to "ä", "ouml" to "ö", "uuml" to "ü", "Auml" to "Ä", "Ouml" to "Ö", "Uuml" to "Ü", "szlig" to "ß",
    )

    private val formula = Regex("""(?s)\\\((.+?)\\\)|\\\[(.+?)\\]""")
    private val simple = Regex("""[\w\s+=<>,.()'|;&-]+""")

    /** The question in plain words for the front of the stack. Null if there is nothing to read. */
    fun preview(html: String): String? {
        val text = html.replace(formula) { m -> m.value.drop(2).dropLast(2).takeIf { simple.matches(it) && '_' !in it } ?: "[Formel]" }
            .replace(hidden, " ").replace(breaks, " ").replace(tags, "")
            .replace(entity) { decode(it.groupValues[1]) ?: it.value }
            .replace(Regex("""[\s\u00a0]+"""), " ").trim()
        return text.takeIf { it.replace("[Formel]", "").any(Char::isLetterOrDigit) }
    }

    private fun decode(name: String) = when {
        name.startsWith("#x", ignoreCase = true) -> name.drop(2).toIntOrNull(16)?.let { String(Character.toChars(it)) }
        name.startsWith("#") -> name.drop(1).toIntOrNull()?.let { String(Character.toChars(it)) }
        else -> names[name]
    }

    private val rule = Regex("""([^{}]+)\{([^{}]*)\}""")
    private val own = Regex("""^(\.card|\.cloze|\.night_?mode\s*\.(card|cloze)|\.card\.night_?mode|(\.cloze|\.card)\s*(b|i|u)|#image-occlusion-canvas)$""", RegexOption.IGNORE_CASE)
    private val common = mapOf(
        "font-family" to Regex("arial.*"), "font-size" to Regex("20px"), "text-align" to Regex("center"), "line-height" to Regex(".*"),
        "color" to Regex("black|#000|#000000"), "background-color" to Regex("white|#fff|#ffffff"),
    )

    /**
     * True for the style Anki gives every new note type. Nobody chose it, so the app may set these
     * cards in its own type. As soon as anything was changed by hand, the card stays as it is.
     */
    fun isPlain(css: String): Boolean {
        val clean = css.replace(Regex("""(?s)/\*.*?\*/"""), "").trim()
        if ('@' in clean) return false
        val rules = rule.findAll(clean).map { it.groupValues[1].trim() to it.groupValues[2] }.toList()
        if (rule.replace(clean, "").isNotBlank() || rules.none { it.first == ".card" }) return false
        return rules.all { (selector, body) ->
            selector.split(',').all { own.matches(it.trim()) } && (selector != ".card" || body.split(';').filter { it.isNotBlank() }.all { line ->
                val (key, value) = line.split(':', limit = 2).map { it.trim().lowercase() }.let { it[0] to it.getOrElse(1) { "" } }
                common[key]?.matches(value) == true
            })
        }
    }

    /** AnkiDroid's own editor does the same: lines as lines, all other marks stay visible. */
    fun toEdit(value: String) = value.replace(Regex("""<br\s*/?>"""), "\n")

    fun fromEdit(text: String) = text.replace("\n", "<br>")
}
