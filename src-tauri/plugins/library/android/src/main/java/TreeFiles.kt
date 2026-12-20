package com.readmax.library

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.io.InputStream

/**
 * My files on Android: changes inside a library folder's tree. Every change
 * first checks that Readmax holds write access on the tree; a folder added
 * before 0.4.13 has read access only, and the page then offers to allow
 * changes (CatalogHttp.NO_WRITE is the message it looks for).
 */
object TreeFiles {
    private fun mayWrite(context: Context, tree: String) {
        val uri = Uri.parse(tree)
        val ok = context.contentResolver.persistedUriPermissions.any {
            it.uri == uri && it.isWritePermission
        }
        if (!ok) throw IllegalStateException(CatalogHttp.NO_WRITE)
    }

    /** The folder as a document: the tree's own top, or a folder under it. */
    private fun dirDoc(tree: String, dir: String): Uri {
        val d = Uri.parse(dir)
        return if (dir == tree) {
            DocumentsContract.buildDocumentUriUsingTree(d, DocumentsContract.getTreeDocumentId(d))
        } else d
    }

    fun createFolder(context: Context, tree: String, dir: String, name: String): String {
        mayWrite(context, tree)
        val made = DocumentsContract.createDocument(
            context.contentResolver, dirDoc(tree, dir), Document.MIME_TYPE_DIR, name,
        ) ?: throw IllegalStateException("the folder refused a new folder named $name")
        return made.toString()
    }

    fun rename(context: Context, tree: String, uri: String, name: String): String {
        mayWrite(context, tree)
        val done = DocumentsContract.renameDocument(context.contentResolver, Uri.parse(uri), name)
        // Null: renamed in place, the URI still names it.
        return (done ?: Uri.parse(uri)).toString()
    }

    /**
     * Moves a document between two folders. The provider does it in one step
     * when it can (the phone's own storage does, inside one volume); a file
     * it cannot move is copied and the original deleted. A folder it cannot
     * move is refused, so a half-copied folder is never left behind.
     */
    fun move(context: Context, tree: String, uri: String, from: String, toTree: String, to: String): String {
        mayWrite(context, tree)
        mayWrite(context, toTree)
        val resolver = context.contentResolver
        val doc = Uri.parse(uri)
        val target = dirDoc(toTree, to)
        try {
            val moved = DocumentsContract.moveDocument(resolver, doc, dirDoc(tree, from), target)
            if (moved != null) return moved.toString()
        } catch (e: Exception) {
            Log.w("Readmax", "MYFILES moveDocument failed for $uri: $e; copying instead")
        }
        val type = resolver.getType(doc)
        if (type == Document.MIME_TYPE_DIR) {
            throw IllegalStateException("this folder cannot be moved there")
        }
        Log.i("Readmax", "MYFILES moving $uri by copy and delete")
        val name = displayName(context, doc)
        val made = copyInto(context, uri, toTree, to, name)
        if (!DocumentsContract.deleteDocument(resolver, doc)) {
            throw IllegalStateException("copied, but the original would not delete")
        }
        return made
    }

    fun delete(context: Context, tree: String, uri: String) {
        mayWrite(context, tree)
        if (!DocumentsContract.deleteDocument(context.contentResolver, Uri.parse(uri)))
            throw IllegalStateException("the folder would not delete it")
    }

    /** Copies a file or a document into the folder `dir`, under `name`. */
    fun copyInto(context: Context, from: String, tree: String, dir: String, name: String): String {
        mayWrite(context, tree)
        val resolver = context.contentResolver
        // octet-stream: the folder keeps the name as given.
        val doc = DocumentsContract.createDocument(
            resolver, dirDoc(tree, dir), "application/octet-stream", name,
        ) ?: throw IllegalStateException("the folder refused a new file named $name")
        try {
            val out = resolver.openOutputStream(doc) ?: throw IllegalStateException("cannot write $name")
            out.use { o -> openInput(context, from).use { it.copyTo(o, 64 * 1024) } }
        } catch (e: Exception) {
            DocumentsContract.deleteDocument(resolver, doc)
            throw e
        }
        return doc.toString()
    }

    private fun openInput(context: Context, from: String): InputStream =
        if (from.startsWith("content://"))
            context.contentResolver.openInputStream(Uri.parse(from))
                ?: throw IllegalStateException("cannot read $from")
        else FileInputStream(File(from))

    private fun displayName(context: Context, doc: Uri): String {
        context.contentResolver.query(doc, arrayOf(Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst() && !c.isNull(0)) return c.getString(0)
        }
        return doc.lastPathSegment?.substringAfterLast('/') ?: "file"
    }
}
