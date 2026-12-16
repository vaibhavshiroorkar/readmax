package com.readmax.library

import android.content.Context
import android.net.ConnectivityManager
import android.net.Uri
import android.os.Environment
import android.os.StatFs
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import org.json.JSONObject

/**
 * Book sync's transfers on Android: Drive's resumable upload and ranged
 * download, with the same rules as the Rust side for Windows
 * (src-tauri/src/book_sync/desktop.rs and protocol.rs). Rust checks a
 * finished download's partial MD5 before the book enters the library.
 */
object DriveTransfer {
    private const val UPLOAD_URL =
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,md5Checksum,size"
    private const val FILES_URL = "https://www.googleapis.com/drive/v3/files"
    /** 32 x 256 KiB: Drive wants chunks in multiples of 256 KiB. */
    private const val CHUNK = 32 * 256 * 1024
    private const val CONNECT_TIMEOUT_MS = 20_000
    private const val READ_TIMEOUT_MS = 60_000

    class Uploaded(val id: String, val md5: String)

    private fun open(url: String, method: String, token: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = CONNECT_TIMEOUT_MS
            readTimeout = READ_TIMEOUT_MS
            // 308 means "carry on" in a resumable upload, not a redirect.
            instanceFollowRedirects = false
            setRequestProperty("Authorization", "Bearer $token")
        }

    /** Drive's refusal, worded like the Rust side so the page maps it. */
    private fun refused(context: String, conn: HttpURLConnection): IllegalStateException {
        val body = try {
            conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
        } catch (e: Exception) {
            ""
        }
        val reason = try {
            JSONObject(body).getJSONObject("error").getJSONArray("errors")
                .getJSONObject(0).optString("reason", "")
        } catch (e: Exception) {
            ""
        }
        return IllegalStateException("$context: Google Drive answered HTTP ${conn.responseCode} $reason")
    }

    /** The next byte Drive wants, from `Range: bytes=0-42`. */
    fun nextOffset(range: String?): Long =
        range?.removePrefix("bytes=")?.split('-')?.getOrNull(1)?.trim()?.toLongOrNull()?.plus(1) ?: 0L

    private fun openInput(context: Context, from: String): InputStream =
        if (from.startsWith("content://"))
            context.contentResolver.openInputStream(Uri.parse(from))
                ?: throw IllegalStateException("cannot read $from")
        else FileInputStream(File(from))

    private fun md5Hex(input: InputStream): String {
        val digest = MessageDigest.getInstance("MD5")
        input.use {
            val buffer = ByteArray(256 * 1024)
            while (true) {
                val n = it.read(buffer)
                if (n < 0) break
                digest.update(buffer, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    fun upload(
        context: Context,
        token: String,
        uri: String,
        size: Long,
        name: String,
        parent: String,
        hash: String,
        sessionFile: String,
    ): Uploaded {
        val saved = File(sessionFile)
        var session: String? = null
        var offset = 0L
        if (saved.exists()) {
            val kept = try { JSONObject(saved.readText()) } catch (e: Exception) { null }
            if (kept != null && kept.optLong("size") == size) {
                val uriKept = kept.getString("uri")
                val conn = open(uriKept, "PUT", token).apply {
                    setRequestProperty("Content-Range", "bytes */$size")
                    doOutput = true
                    setFixedLengthStreamingMode(0)
                }
                try {
                    when (conn.responseCode) {
                        200, 201 -> return finish(context, token, uri, saved, conn)
                        308 -> {
                            session = uriKept
                            offset = nextOffset(conn.getHeaderField("Range"))
                        }
                        404, 410 -> session = null
                        else -> throw refused("resuming the upload", conn)
                    }
                } finally {
                    conn.disconnect()
                }
            }
        }
        if (session == null) {
            session = start(token, size, name, parent, hash)
            saved.parentFile?.mkdirs()
            saved.writeText(JSONObject().apply {
                put("uri", session)
                put("size", size)
            }.toString())
            offset = 0L
        }

        openInput(context, uri).use { input ->
            var skipped = 0L
            while (skipped < offset) {
                val n = input.skip(offset - skipped)
                if (n <= 0) throw IllegalStateException("$name is shorter than before")
                skipped += n
            }
            val buffer = ByteArray(CHUNK)
            while (true) {
                val len = minOf(CHUNK.toLong(), size - offset).toInt()
                var read = 0
                while (read < len) {
                    val n = input.read(buffer, read, len - read)
                    if (n < 0) throw IllegalStateException("$name ended early")
                    read += n
                }
                val conn = open(session!!, "PUT", token).apply {
                    val range = if (len == 0) "bytes */$size" else "bytes $offset-${offset + len - 1}/$size"
                    setRequestProperty("Content-Range", range)
                    doOutput = true
                    setFixedLengthStreamingMode(len)
                }
                try {
                    conn.outputStream.use { it.write(buffer, 0, len) }
                    when (conn.responseCode) {
                        200, 201 -> return finish(context, token, uri, saved, conn)
                        308 -> {
                            val next = nextOffset(conn.getHeaderField("Range"))
                            // Drive may keep less than was sent; go back to it.
                            if (next != offset + len) return upload(context, token, uri, size, name, parent, hash, sessionFile)
                            offset = next
                        }
                        404, 410 -> {
                            saved.delete()
                            throw IllegalStateException("Drive ended the upload; it starts again on the next sync")
                        }
                        else -> throw refused("uploading", conn)
                    }
                } finally {
                    conn.disconnect()
                }
            }
        }
    }

    private fun start(token: String, size: Long, name: String, parent: String, hash: String): String {
        val meta = JSONObject().apply {
            put("name", name)
            put("parents", org.json.JSONArray().put(parent))
            put("appProperties", JSONObject().put("hash", hash))
        }.toString().toByteArray()
        val conn = open(UPLOAD_URL, "POST", token).apply {
            setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            setRequestProperty("X-Upload-Content-Type", "application/octet-stream")
            setRequestProperty("X-Upload-Content-Length", size.toString())
            doOutput = true
            setFixedLengthStreamingMode(meta.size)
        }
        try {
            conn.outputStream.use { it.write(meta) }
            if (conn.responseCode !in 200..299) throw refused("starting the upload", conn)
            return conn.getHeaderField("Location")
                ?: throw IllegalStateException("Drive sent no upload address")
        } finally {
            conn.disconnect()
        }
    }

    /** Compares Drive's checksum with the file's; a mismatch removes the copy. */
    private fun finish(context: Context, token: String, uri: String, saved: File, conn: HttpURLConnection): Uploaded {
        val reply = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        saved.delete()
        val id = reply.getString("id")
        val remote = reply.optString("md5Checksum", "")
        val local = md5Hex(openInput(context, uri))
        if (!remote.equals(local, ignoreCase = true)) {
            val del = open("$FILES_URL/$id", "DELETE", token)
            try { del.responseCode } finally { del.disconnect() }
            throw IllegalStateException("the copy in Drive did not match the file; it uploads again next time")
        }
        return Uploaded(id, local)
    }

    /** Downloads into `part`, carrying on from what is already there. */
    fun download(token: String, fileId: String, size: Long, part: String) {
        val file = File(part)
        file.parentFile?.mkdirs()
        var have = if (file.exists()) file.length() else 0L
        if (have > size) {
            file.delete()
            have = 0L
        }
        if (have == size) return
        val conn = open("$FILES_URL/$fileId?alt=media", "GET", token).apply {
            if (have > 0) setRequestProperty("Range", "bytes=$have-")
        }
        try {
            val append = when (conn.responseCode) {
                206 -> true
                200 -> false
                else -> throw refused("downloading", conn)
            }
            conn.inputStream.use { input ->
                java.io.FileOutputStream(file, append).use { input.copyTo(it, 64 * 1024) }
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun mayWrite(context: Context, tree: Uri): Boolean =
        context.contentResolver.persistedUriPermissions.any { it.uri == tree && it.isWritePermission }

    /** Copies a file or a document into a folder tree. Returns the name it
     *  got there: the folder may add " (1)" to a taken one. */
    fun copyIntoTree(context: Context, from: String, tree: String, name: String): String {
        val treeUri = Uri.parse(tree)
        if (!mayWrite(context, treeUri)) throw IllegalStateException(CatalogHttp.NO_WRITE)
        val resolver = context.contentResolver
        val parent = DocumentsContract.buildDocumentUriUsingTree(
            treeUri, DocumentsContract.getTreeDocumentId(treeUri),
        )
        // octet-stream: the folder keeps the name as given.
        val doc = try {
            DocumentsContract.createDocument(resolver, parent, "application/octet-stream", name)
        } catch (e: SecurityException) {
            throw IllegalStateException(CatalogHttp.NO_WRITE)
        } ?: throw IllegalStateException("the folder refused a new file named $name")
        try {
            val out = resolver.openOutputStream(doc) ?: throw IllegalStateException("cannot write $name")
            out.use { o -> openInput(context, from).use { it.copyTo(o, 64 * 1024) } }
        } catch (e: Exception) {
            DocumentsContract.deleteDocument(resolver, doc)
            throw e
        }
        resolver.query(doc, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return c.getString(0)
        }
        return name
    }

    fun deleteDocument(context: Context, uri: String) {
        if (!DocumentsContract.deleteDocument(context.contentResolver, Uri.parse(uri)))
            throw IllegalStateException("the folder would not delete $uri")
    }

    /** Mobile data and the free space on the shared storage books go to. */
    fun metered(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        return cm.isActiveNetworkMetered
    }

    fun freeBytes(): Long = StatFs(Environment.getExternalStorageDirectory().path).availableBytes
}
