package com.readmax.library

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Downloads a Readmax APK and hands it to Android's installer. Android
 * installs it only when its signing key matches the installed app's, so a
 * swapped file cannot replace Readmax; the link check below just keeps the
 * app from downloading anything else.
 */
object ApkUpdater {
    const val RELEASE_INFO =
        "https://github.com/vaibhavshiroorkar/readmax-releases/releases/latest/download/android.json"
    private const val RELEASE_PREFIX =
        "https://github.com/vaibhavshiroorkar/readmax-releases/releases/download/"
    private const val TIMEOUT_MS = 20_000

    private fun open(url: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = TIMEOUT_MS
            readTimeout = TIMEOUT_MS
            // GitHub answers release links with a redirect to its file host.
            instanceFollowRedirects = true
        }

    fun fetchReleaseInfo(): String {
        val conn = open(RELEASE_INFO)
        try {
            if (conn.responseCode != 200)
                throw IllegalStateException("android.json: HTTP ${conn.responseCode}")
            return conn.inputStream.bufferedReader().use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    fun checkLink(url: String) {
        if (!url.startsWith(RELEASE_PREFIX) || !url.endsWith(".apk"))
            throw IllegalArgumentException("not a Readmax release: $url")
    }

    /** Android 8 and later ask the user once to let Readmax install apps. */
    fun mayInstall(activity: Activity): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            activity.packageManager.canRequestPackageInstalls()

    fun openInstallPermission(activity: Activity) {
        activity.startActivity(
            Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${activity.packageName}"),
            )
        )
    }

    /** Downloads into the cache, reporting whole percents. */
    fun download(activity: Activity, url: String, onPercent: (Int) -> Unit): File {
        val dir = File(activity.cacheDir, "updates").apply { mkdirs() }
        val target = File(dir, "Readmax.apk")
        val partial = File(dir, "Readmax.apk.part")
        val conn = open(url)
        try {
            if (conn.responseCode != 200)
                throw IllegalStateException("APK download: HTTP ${conn.responseCode}")
            val total = conn.contentLengthLong
            var done = 0L
            var last = -1
            conn.inputStream.use { input ->
                partial.outputStream().use { output ->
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
                throw IllegalStateException("APK download stopped at $done of $total bytes")
        } finally {
            conn.disconnect()
        }
        if (target.exists() && !target.delete())
            throw IllegalStateException("could not replace ${target.path}")
        if (!partial.renameTo(target))
            throw IllegalStateException("could not move the download to ${target.path}")
        return target
    }

    fun startInstall(activity: Activity, apk: File) {
        val uri = FileProvider.getUriForFile(
            activity, "${activity.packageName}.fileprovider", apk
        )
        activity.startActivity(
            Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
        )
    }
}
