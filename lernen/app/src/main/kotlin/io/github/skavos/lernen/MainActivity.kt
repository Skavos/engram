package io.github.skavos.lernen

import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.skavos.lernen.anki.Act
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.ui.Actions
import io.github.skavos.lernen.ui.App

class MainActivity : ComponentActivity() {
    private val model: LernenModel by viewModels()
    private val media get() = (application as LernenApp).media
    private var player: MediaPlayer? = null

    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { allowed ->
        // Refused for good: Android no longer asks, only its settings page helps.
        if (!allowed && !shouldShowRequestPermissionRationale(AnkiDroid.PERMISSION)) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
        }
        model.refresh()
    }

    private val folder = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        result.data?.data?.let(media::accept)
        model.refresh()
    }

    private val actions = object : Actions {
        override fun allow() = permission.launch(AnkiDroid.PERMISSION)
        override fun openPictures() = folder.launch(media.askIntent())
        override fun openAnkiDroid() { packageManager.getLaunchIntentForPackage(AnkiDroid.PACKAGE)?.let(::go) }

        /** Ask for the pictures if that can help, else show the card in AnkiDroid's own card browser. */
        override fun openMissing() {
            if (media.state == Pictures.ASK) return openPictures()
            val note = model.screen.value.study?.card?.ref?.noteId ?: return
            go(Intent(Intent.ACTION_VIEW, "anki://x-callback-url/browser?search=nid:$note".toUri()).setPackage(AnkiDroid.PACKAGE))
        }

        /** Only AnkiDroid may talk to AnkiWeb. This opens it, and it syncs at once. */
        override fun sync() {
            if (model.screen.value.study != null) model.close()
            go(Intent("com.ichi2.anki.DO_SYNC").setPackage(AnkiDroid.PACKAGE))
        }

        override fun retry() { model.refresh() }
        override fun front(subject: Subject) = model.bringForward(subject)
        override fun start() = model.start()
        override fun reveal(typed: String?) = model.reveal(typed)
        override fun act(act: Act) = model.act(act)
        override fun undo() { model.undo() }
        override fun edit() { model.edit() }
        override fun keepDraft(values: List<String>) = model.keepDraft(values)
        override fun save(values: List<String>) { model.save(values) }
        override fun close() { model.close() }
        override fun lookUpKnowledge() = model.lookUpKnowledge()

        override fun play(sound: String, asked: Boolean) {
            player?.release()
            val uri = media.uri(sound) ?: return if (asked) openMissing() else Unit
            player = runCatching { MediaPlayer().apply { setDataSource(this@MainActivity, uri); setOnPreparedListener { start() }; prepareAsync() } }.getOrNull()
        }

        private fun go(intent: Intent) { runCatching { startActivity(intent) } }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        WebView.setWebContentsDebuggingEnabled(false)
        setContent {
            val screen by model.screen.collectAsStateWithLifecycle()
            App(screen, media, actions)
        }
    }

    override fun onStart() {
        super.onStart()
        model.refresh()
    }

    override fun onStop() {
        model.leave()
        player?.release()
        player = null
        super.onStop()
    }
}
