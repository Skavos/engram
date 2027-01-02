package io.github.skavos.lernen.card

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import io.github.skavos.lernen.Pictures
import io.github.skavos.lernen.anki.AnkiDroid
import java.io.InputStream

/**
 * Pictures and sounds. AnkiDroid's interface only gives their names, not the files. AnkiDroid from
 * F-Droid or GitHub keeps them in the shared folder AnkiDroid/collection.media, which the user can
 * open for this app once, for reading only. The Play Store version keeps them locked away.
 */
class MediaFolder(private val context: Context) {
    private val resolver = context.contentResolver

    val state get() = when {
        granted != null -> Pictures.OPEN
        fromPlayStore -> Pictures.LOCKED
        else -> Pictures.ASK
    }

    private val fromPlayStore get() = runCatching {
        context.packageManager.getInstallSourceInfo(AnkiDroid.PACKAGE).installingPackageName == "com.android.vending"
    }.getOrDefault(false)

    val granted: Uri? get() = resolver.persistedUriPermissions.firstOrNull { it.isReadPermission }?.uri

    /** Opens Android's folder picker right at AnkiDroid's media folder. */
    fun askIntent(): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        .putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri(STORAGE, MEDIA))
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)

    fun accept(tree: Uri): Boolean {
        if (folder(tree) == null) return false
        resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return true
    }

    fun uri(name: String): Uri? {
        if (name.isBlank() || name.startsWith(".") || '/' in name || '\\' in name) return null
        val tree = granted ?: return null
        val folder = folder(tree) ?: return null
        return DocumentsContract.buildDocumentUriUsingTree(tree, "$folder/$name")
    }

    fun open(name: String): InputStream? = uri(name)?.let { runCatching { resolver.openInputStream(it) }.getOrNull() }

    /** Both choices are fine: the AnkiDroid folder itself or collection.media inside it. */
    private fun folder(tree: Uri): String? {
        val id = DocumentsContract.getTreeDocumentId(tree).trimEnd('/')
        return when {
            id.endsWith("/collection.media") -> id
            id.substringAfterLast(':').substringAfterLast('/') == "AnkiDroid" -> "$id/collection.media"
            else -> null
        }
    }

    private companion object {
        const val STORAGE = "com.android.externalstorage.documents"
        const val MEDIA = "primary:AnkiDroid/collection.media"
    }
}
