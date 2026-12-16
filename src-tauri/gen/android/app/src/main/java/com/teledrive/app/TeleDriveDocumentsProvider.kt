package com.teledrive.app

import android.database.Cursor
import android.database.MatrixCursor
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract.Document
import android.provider.DocumentsContract.Root
import android.provider.DocumentsProvider
import android.webkit.MimeTypeMap
import java.io.File

class TeleDriveDocumentsProvider : DocumentsProvider() {
    private val rootCols = arrayOf(
        Root.COLUMN_ROOT_ID, Root.COLUMN_FLAGS, Root.COLUMN_ICON,
        Root.COLUMN_TITLE, Root.COLUMN_SUMMARY, Root.COLUMN_DOCUMENT_ID
    )
    private val docCols = arrayOf(
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_MIME_TYPE,
        Document.COLUMN_DISPLAY_NAME, Document.COLUMN_LAST_MODIFIED,
        Document.COLUMN_FLAGS, Document.COLUMN_SIZE
    )
    private fun baseDir(): File = File(context!!.filesDir, "teledrive_offline").apply { mkdirs() }
    override fun onCreate(): Boolean = true

    override fun queryRoots(projection: Array<out String>?): Cursor {
        val c = MatrixCursor(projection ?: rootCols)
        c.newRow().apply {
            add(Root.COLUMN_ROOT_ID, "teledrive_root")
            add(Root.COLUMN_FLAGS, Root.FLAG_SUPPORTS_RECENTS or Root.FLAG_SUPPORTS_IS_CHILD)
            add(Root.COLUMN_ICON, R.mipmap.ic_launcher)
            add(Root.COLUMN_TITLE, "TeleDrive")
            add(Root.COLUMN_SUMMARY, "Telegram Cloud Storage")
            add(Root.COLUMN_DOCUMENT_ID, "root")
        }
        return c
    }

    private fun resolve(docId: String): File = if (docId == "root") baseDir() else File(baseDir(), docId)

    private fun addFile(c: MatrixCursor, f: File, docId: String) {
        val mime = if (f.isDirectory) Document.MIME_TYPE_DIR else MimeTypeMap.getSingleton().getMimeTypeFromExtension(f.extension.lowercase()) ?: "application/octet-stream"
        c.newRow().apply {
            add(Document.COLUMN_DOCUMENT_ID, docId)
            add(Document.COLUMN_MIME_TYPE, mime)
            add(Document.COLUMN_DISPLAY_NAME, if (docId == "root") "TeleDrive" else f.name)
            add(Document.COLUMN_LAST_MODIFIED, f.lastModified())
            add(Document.COLUMN_FLAGS, 0)
            add(Document.COLUMN_SIZE, f.length())
        }
    }

    override fun queryDocument(docId: String, projection: Array<out String>?): Cursor = MatrixCursor(projection ?: docCols).also { addFile(it, resolve(docId), docId) }

    override fun queryChildDocuments(parentId: String, projection: Array<out String>?, sortOrder: String?): Cursor = MatrixCursor(projection ?: docCols).also { c ->
        resolve(parentId).listFiles()?.forEach { f -> addFile(c, f, if (parentId == "root") f.name else "$parentId/${f.name}") }
    }

    override fun openDocument(docId: String, mode: String, signal: CancellationSignal?): ParcelFileDescriptor = ParcelFileDescriptor.open(resolve(docId), ParcelFileDescriptor.parseMode(mode))
}
