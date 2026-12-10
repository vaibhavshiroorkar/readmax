package com.readmax.library

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import androidx.documentfile.provider.DocumentFile

data class TreeCounts(val files: Int, val folders: Int)

/** Two ways to walk a Storage Access Framework tree, kept side by side for M1 timing. */
object TreeLister {
    /** Simple API, but isDirectory() runs one provider query per child. */
    fun withDocumentFile(context: Context, tree: Uri): TreeCounts {
        val root = DocumentFile.fromTreeUri(context, tree)
            ?: throw IllegalStateException("Cannot open folder $tree")
        var files = 0
        var folders = 0
        val pending = ArrayDeque<DocumentFile>().apply { add(root) }
        while (pending.isNotEmpty()) {
            for (child in pending.removeLast().listFiles()) {
                if (child.isDirectory) {
                    folders++
                    pending.add(child)
                } else {
                    files++
                }
            }
        }
        return TreeCounts(files, folders)
    }

    /** One query per folder, reading only the id and MIME type columns. */
    fun withDocumentsContract(resolver: ContentResolver, tree: Uri): TreeCounts {
        val projection = arrayOf(Document.COLUMN_DOCUMENT_ID, Document.COLUMN_MIME_TYPE)
        var files = 0
        var folders = 0
        val pending = ArrayDeque<String>().apply { add(DocumentsContract.getTreeDocumentId(tree)) }
        while (pending.isNotEmpty()) {
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, pending.removeLast())
            resolver.query(children, projection, null, null, null)?.use { cursor ->
                while (cursor.moveToNext()) {
                    if (cursor.getString(1) == Document.MIME_TYPE_DIR) {
                        folders++
                        pending.add(cursor.getString(0))
                    } else {
                        files++
                    }
                }
            } ?: throw IllegalStateException("Provider returned no cursor for $children")
        }
        return TreeCounts(files, folders)
    }
}
