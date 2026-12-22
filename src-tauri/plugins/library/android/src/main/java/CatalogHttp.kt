package com.readmax.library

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.webkit.CookieManager
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Online catalogs on Android: feeds as text, and books downloaded into a
 * library folder (a folder grant). Windows does the same in Rust
 * (src-tauri/src/catalog/desktop.rs); Rust picks the file name for both.
 */
object CatalogHttp {
    private const val CONNECT_TIMEOUT_MS = 20_000
    /** Per read, not in total: a large book may take minutes. */
    private const val READ_TIMEOUT_MS = 60_000
    private const val MAX_FEED_BYTES = 8 * 1024 * 1024
    private const val MAX_REDIRECTS = 5
    const val NO_WRITE =
        "Readmax can only read this folder. Allow downloads to save books into it."

    class Text(val url: String, val contentType: String, val body: String)

    /** A download the Internet tab's WebView started: it goes out with the
     *  site's cookies and the WebView's user agent, as the browser would. */
    class Site(val userAgent: String?)

    /** HttpURLConnection never follows a redirect between http and https,
     *  and catalog hosts use them, so redirects are followed here. */
    private fun open(url: String, accept: String, site: Site? = null): HttpURLConnection {
        var current = URL(url)
        for (hop in 0..MAX_REDIRECTS) {
            if (current.protocol != "http" && current.protocol != "https")
                throw IllegalArgumentException("not a web link: $current")
            val conn = (current.openConnection() as HttpURLConnection).apply {
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                instanceFollowRedirects = false
                setRequestProperty("Accept", accept)
                setRequestProperty("User-Agent", site?.userAgent ?: "Readmax")
                if (site != null)
                    CookieManager.getInstance().getCookie(current.toString())
                        ?.let { setRequestProperty("Cookie", it) }
            }
            SharedHosts.prepare(conn)
            val code = conn.responseCode
            if (code in 300..399) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location == null) throw IllegalStateException("$current: HTTP $code without a target")
                current = URL(current, location)
                continue
            }
            if (code !in 200..299) {
                conn.disconnect()
                throw IllegalStateException("$current: HTTP $code")
            }
            return conn
        }
        throw IllegalStateException("$url: more than $MAX_REDIRECTS redirects")
    }

    fun getText(url: String): Text {
        val conn = open(url, "application/atom+xml, application/opds+json, application/xml;q=0.9, */*;q=0.5")
        try {
            val bytes = conn.inputStream.use { input ->
                val out = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    out.write(buffer, 0, n)
                    if (out.size() > MAX_FEED_BYTES)
                        throw IllegalStateException("$url: over 8 MB, not a catalog feed")
                }
                out.toByteArray()
            }
            return Text(conn.url.toString(), conn.contentType ?: "", String(bytes, Charsets.UTF_8))
        } finally {
            conn.disconnect()
        }
    }

    /** A finished download in the folder. */
    class Saved(val name: String, val uri: String)

    private fun mayWrite(context: Context, tree: Uri): Boolean =
        context.contentResolver.persistedUriPermissions.any { it.uri == tree && it.isWritePermission }

    /**
     * Downloads into the cache first and copies the finished file into the
     * folder, so a failed download never leaves half a book in the library.
     * Returns the file there: the folder may add " (1)" to a taken name.
     */
    fun downloadToTree(
        context: Context,
        url: String,
        tree: String,
        name: String,
        site: Site?,
        onPercent: (Int) -> Unit,
    ): Saved {
        val treeUri = Uri.parse(tree)
        if (!mayWrite(context, treeUri)) throw IllegalStateException(NO_WRITE)
        val dir = File(context.cacheDir, "catalog").apply { mkdirs() }
        val temp = File.createTempFile("book", ".part", dir)
        try {
            val conn = open(url, "*/*", site)
            try {
                val total = conn.contentLengthLong
                var done = 0L
                var last = -1
                conn.inputStream.use { input ->
                    temp.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buffer)
                            if (n < 0) break
                            output.write(buffer, 0, n)
                            done += n
                            if (total > 0) {
                                val percent = (done * 100 / total).toInt()
                                if (percent != last) {
                                    last = percent
                                    onPercent(percent)
                                }
                            }
                        }
                    }
                }
                if (total > 0 && done != total)
                    throw IllegalStateException("$url: the download stopped at $done of $total bytes")
            } finally {
                conn.disconnect()
            }
            return copyInto(context, treeUri, temp, name)
        } finally {
            temp.delete()
        }
    }

    private fun copyInto(context: Context, treeUri: Uri, file: File, name: String): Saved {
        val resolver = context.contentResolver
        val parent = DocumentsContract.buildDocumentUriUsingTree(
            treeUri, DocumentsContract.getTreeDocumentId(treeUri),
        )
        // octet-stream: the folder keeps the name as given and adds no
        // extension of its own.
        val doc = try {
            DocumentsContract.createDocument(resolver, parent, "application/octet-stream", name)
        } catch (e: SecurityException) {
            throw IllegalStateException(NO_WRITE)
        } ?: throw IllegalStateException("the folder refused a new file named $name")
        try {
            val out = resolver.openOutputStream(doc) ?: throw IllegalStateException("cannot write $name")
            out.use { o -> file.inputStream().use { it.copyTo(o) } }
        } catch (e: Exception) {
            DocumentsContract.deleteDocument(resolver, doc)
            throw e
        }
        resolver.query(doc, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return Saved(c.getString(0), doc.toString())
        }
        return Saved(name, doc.toString())
    }
}
