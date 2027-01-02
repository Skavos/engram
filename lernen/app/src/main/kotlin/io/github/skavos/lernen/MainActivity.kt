package io.github.skavos.lernen

import android.content.Intent
import android.media.MediaPlayer
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import io.github.skavos.lernen.anki.AnkiDroid
import io.github.skavos.lernen.ui.App

class MainActivity : ComponentActivity() {
    private val model: LernenModel by viewModels()
    private var player: MediaPlayer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        WebView.setWebContentsDebuggingEnabled(false)
        val media = (application as LernenApp).media
        setContent {
            val screen by model.screen.collectAsStateWithLifecycle()
            val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed ->
                // Refused for good: Android no longer asks, only its settings page helps.
                if (!allowed && !shouldShowRequestPermissionRationale(AnkiDroid.PERMISSION)) {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
                }
                model.refresh()
            }
            val folder = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
                result.data?.data?.let(media::accept)
                model.refresh()
            }
            BackHandler(enabled = screen.study != null) { model.close() }
            App(
                screen = screen,
                media = media,
                onPermission = { permission.launch(AnkiDroid.PERMISSION) },
                onFolder = { folder.launch(media.askIntent()) },
                onAnkiDroid = { packageManager.getLaunchIntentForPackage(AnkiDroid.PACKAGE)?.let(::startActivity) },
                onOpen = { model.open(it) },
                onReveal = model::reveal,
                onAnswer = model::answer,
                onUndo = model::undo,
                onClose = { model.close() },
                onSound = ::play,
            )
        }
    }

    override fun onStart() {
        super.onStart()
        model.refresh()
    }

    override fun onStop() {
        model.leave()
        super.onStop()
    }

    private fun play(name: String) {
        val uri = (application as LernenApp).media.uri(name) ?: return
        player?.release()
        player = runCatching { MediaPlayer().apply { setDataSource(this@MainActivity, uri); setOnPreparedListener { start() }; prepareAsync() } }.getOrNull()
    }
}
