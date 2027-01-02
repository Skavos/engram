package io.github.skavos.lernen.card

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.webkit.MimeTypeMap
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream

/**
 * The one page all cards are shown on. Card templates may run scripts, so the page is shut in: the
 * app has no internet permission, and the page sees only its own files and the media folder.
 */
@SuppressLint("SetJavaScriptEnabled", "ViewConstructor")
class CardView(
    context: Context,
    private val media: MediaFolder,
    private val onSound: (String) -> Unit,
    private val onLost: () -> Unit,
) : WebView(context) {
    private var ready = false
    private var waiting: String? = null

    init {
        settings.javaScriptEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.textZoom = (resources.configuration.fontScale * 100).toInt()
        setBackgroundColor(0)
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                ready = true
                waiting?.let { evaluateJavascript(it, null) }
                waiting = null
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest) = answer(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.scheme == "ton") onSound(Uri.decode(request.url.encodedSchemeSpecificPart))
                return true
            }

            /** Android may stop the page to save memory. Unhandled, that would close the whole app. */
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                onLost()
                return true
            }
        }
        loadUrl("$HOST/__app/card.html")
    }

    fun show(script: String) {
        if (ready) evaluateJavascript(script, null) else waiting = script
    }

    private fun answer(url: Uri): WebResourceResponse {
        val path = url.path.orEmpty().removePrefix("/")
        val name = path.removePrefix(OWN).substringAfterLast('/')
        val stream = when {
            url.host != Uri.parse(HOST).host -> null
            path.startsWith(OWN) && name in files -> context.assets.open("card/$name")
            // Media names in cards are relative to the page, so they arrive below /__app/ too.
            else -> media.open(name)
        }
        val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.').lowercase()) ?: "application/octet-stream"
        return if (stream == null) WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        else WebResourceResponse(type, if (type.startsWith("text") || type.endsWith("javascript")) "utf-8" else null, stream)
    }

    private companion object {
        const val HOST = "https://karte.invalid"
        const val OWN = "__app/"
        val files = setOf("card.html", "card.js", "jquery.js", "mathjax.js")
    }
}
