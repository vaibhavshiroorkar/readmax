package com.readmax.library

import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Environment
import android.os.SystemClock
import android.util.Log
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.OpenableColumns
import android.graphics.Color
import android.view.View
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.activity.result.ActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.common.api.ApiException
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.Executors
import org.json.JSONObject

@InvokeArg
class ListTreeArgs {
    lateinit var uri: String
    lateinit var method: String
}

@InvokeArg
class UriArgs {
    lateinit var uri: String
}

@InvokeArg
class CreateFolderArgs {
    lateinit var tree: String
    lateinit var dir: String
    lateinit var name: String
}

@InvokeArg
class RenameDocumentArgs {
    lateinit var tree: String
    lateinit var uri: String
    lateinit var name: String
}

@InvokeArg
class MoveDocumentArgs {
    lateinit var tree: String
    lateinit var uri: String
    lateinit var from: String
    lateinit var toTree: String
    lateinit var to: String
}

@InvokeArg
class InTreeArgs {
    lateinit var tree: String
    lateinit var uri: String
}

@InvokeArg
class CopyIntoArgs {
    lateinit var from: String
    lateinit var tree: String
    lateinit var dir: String
    lateinit var name: String
}

@InvokeArg
class StartInArgs {
    lateinit var startIn: String
}

@InvokeArg
class WebArgs {
    lateinit var url: String
}

@InvokeArg
class SharePairArgs {
    lateinit var address: String
    lateinit var code: String
}

@InvokeArg
class HttpGetArgs {
    lateinit var url: String
}

@InvokeArg
class TreeDownloadArgs {
    lateinit var url: String
    lateinit var tree: String
    lateinit var name: String
    /** Send the Internet tab's cookies for the link (see SiteView). */
    var cookies: Boolean = false
    var userAgent: String? = null
}

@InvokeArg
class SiteBoundsArgs {
    var x: Double = 0.0
    var y: Double = 0.0
    var width: Double = 0.0
    var height: Double = 0.0

    fun toBounds() = SiteView.Bounds(x, y, width, height)
}

@InvokeArg
class SiteArgs {
    lateinit var url: String
    lateinit var bounds: SiteBoundsArgs
}

@InvokeArg
class SiteVisibleArgs {
    var visible: Boolean = true
}

@InvokeArg
class BarsArgs {
    lateinit var color: String
    var light: Boolean = true
}

@InvokeArg
class ReaderModeArgs {
    var keepAwake: Boolean = false
    var volumeKeys: Boolean = false
    lateinit var orientation: String
}

@InvokeArg
class AuthorizeArgs {
    /** Show Google's consent screen when needed; otherwise answer null. */
    var interactive: Boolean = false
    /** Also ask for the Readmax folder in My Drive (book sync). */
    var books: Boolean = false
    /** The Google account, by email; null lets Play services choose. */
    var account: String? = null
}

@InvokeArg
class CopyIntoTreeArgs {
    lateinit var from: String
    lateinit var tree: String
    lateinit var name: String
}

@InvokeArg
class DriveUploadArgs {
    lateinit var token: String
    lateinit var uri: String
    var size: Long = 0
    lateinit var name: String
    lateinit var parent: String
    lateinit var hash: String
    lateinit var sessionFile: String
}

@InvokeArg
class UploadQueueArgs {
    var queue: String? = null
    var mobileData: Boolean = false
}

@InvokeArg
class DriveDownloadArgs {
    lateinit var token: String
    lateinit var fileId: String
    var size: Long = 0
    lateinit var part: String
}

@InvokeArg
class TokenArgs {
    lateinit var token: String
}

@InvokeArg
class ApkArgs {
    lateinit var url: String
}

@TauriPlugin
class LibraryPlugin(private val activity: Activity) : Plugin(activity) {
    // Provider queries can be slow; keep them off the UI thread.
    private val worker = Executors.newSingleThreadExecutor()
    // Calls to the internet: on a network that does not answer, one waits 20 s
    // or more. On `worker`, a book opened right after the start waited for the
    // update check.
    private val network = Executors.newSingleThreadExecutor()
    // Book sync's uploads and downloads take minutes: never in front of a
    // folder listing on `worker`.
    private val transfers = Executors.newSingleThreadExecutor()

    private fun runOn(executor: java.util.concurrent.Executor, invoke: Invoke, work: () -> JSObject?) {
        executor.execute {
            try {
                val result = work()
                if (result == null) invoke.resolve() else invoke.resolve(result)
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    // Books other apps sent (open or share sheet) that Rust has not taken yet.
    private val incoming = mutableListOf<String>()

    override fun load(webView: android.webkit.WebView) {
        super.load(webView)
        val intent = activity.intent
        // Reopened from Recents, the activity gets its first intent again:
        // that book was handled then.
        if (intent != null && (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
            remember(intent)
        }
    }

    override fun onResume(activity: AppCompatActivity) {
        super.onResume(activity)
        WebSheet.closed()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (remember(intent)) trigger("incoming", JSObject())
    }

    /** Keeps the book URIs of a VIEW or SEND intent. Rust checks each one. */
    private fun remember(intent: Intent): Boolean {
        val uris = when (intent.action) {
            Intent.ACTION_VIEW -> listOfNotNull(intent.data)
            Intent.ACTION_SEND -> listOfNotNull(streamOf(intent))
            Intent.ACTION_SEND_MULTIPLE -> streamsOf(intent)
            else -> emptyList()
        }
        if (uris.isEmpty()) return false
        // A grant from the Files app may be lasting; most end with the task.
        if ((intent.flags and Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION) != 0) {
            for (uri in uris) {
                try {
                    activity.contentResolver.takePersistableUriPermission(
                        uri, Intent.FLAG_GRANT_READ_URI_PERMISSION,
                    )
                } catch (e: SecurityException) {
                    Log.w("Readmax", "INCOMING no lasting access to $uri: ${e.message}")
                }
            }
        }
        synchronized(incoming) { uris.forEach { incoming.add(it.toString()) } }
        Log.i("Readmax", "INCOMING ${uris.size} from ${intent.action}")
        return true
    }

    @Suppress("DEPRECATION")
    private fun streamOf(intent: Intent): Uri? =
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }

    @Suppress("DEPRECATION")
    private fun streamsOf(intent: Intent): List<Uri> =
        (if (android.os.Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
        }) ?: emptyList()

    /** Hands the waiting book URIs to Rust, once. */
    @Command
    fun takeIncoming(invoke: Invoke) {
        val uris = JSArray()
        synchronized(incoming) {
            incoming.forEach { uris.put(it) }
            incoming.clear()
        }
        invoke.resolve(JSObject().apply { put("uris", uris) })
    }

    @Command
    fun copyIntoTree(invoke: Invoke) {
        val args = invoke.parseArgs(CopyIntoTreeArgs::class.java)
        runOn(transfers, invoke) {
            JSObject().apply { put("name", DriveTransfer.copyIntoTree(activity, args.from, args.tree, args.name)) }
        }
    }

    // My files (TreeFiles.kt). Copies run with the transfers, the rest on
    // the worker, so neither waits behind a long download.

    @Command
    fun createFolder(invoke: Invoke) {
        val a = invoke.parseArgs(CreateFolderArgs::class.java)
        runOn(worker, invoke) {
            JSObject().apply { put("uri", TreeFiles.createFolder(activity, a.tree, a.dir, a.name)) }
        }
    }

    @Command
    fun renameDocument(invoke: Invoke) {
        val a = invoke.parseArgs(RenameDocumentArgs::class.java)
        runOn(worker, invoke) {
            JSObject().apply { put("uri", TreeFiles.rename(activity, a.tree, a.uri, a.name)) }
        }
    }

    @Command
    fun moveDocument(invoke: Invoke) {
        val a = invoke.parseArgs(MoveDocumentArgs::class.java)
        runOn(transfers, invoke) {
            JSObject().apply {
                put("uri", TreeFiles.move(activity, a.tree, a.uri, a.from, a.toTree, a.to))
            }
        }
    }

    @Command
    fun deleteInTree(invoke: Invoke) {
        val a = invoke.parseArgs(InTreeArgs::class.java)
        runOn(worker, invoke) {
            TreeFiles.delete(activity, a.tree, a.uri)
            JSObject()
        }
    }

    @Command
    fun copyInto(invoke: Invoke) {
        val a = invoke.parseArgs(CopyIntoArgs::class.java)
        runOn(transfers, invoke) {
            JSObject().apply { put("uri", TreeFiles.copyInto(activity, a.from, a.tree, a.dir, a.name)) }
        }
    }

    /** Several books to copy into a folder. Readmax copies them at once, so
     *  no lasting grant is taken: Android caps how many an app may hold. */
    @Command
    fun pickFiles(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(Intent.EXTRA_MIME_TYPES, BOOK_TYPES)
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        startActivityForResult(invoke, intent, "onFilesPicked")
    }

    @ActivityCallback
    fun onFilesPicked(invoke: Invoke, result: ActivityResult) {
        val uris = JSArray()
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            val clip = data.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) uris.put(clip.getItemAt(i).uri.toString())
            } else {
                data.data?.let { uris.put(it.toString()) }
            }
        }
        invoke.resolve(JSObject().apply { put("uris", uris) })
    }

    @Command
    fun deleteDocument(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        runOn(worker, invoke) {
            DriveTransfer.deleteDocument(activity, args.uri)
            JSObject()
        }
    }

    @Command
    fun driveUpload(invoke: Invoke) {
        val a = invoke.parseArgs(DriveUploadArgs::class.java)
        runOn(transfers, invoke) {
            val done = DriveTransfer.upload(activity, a.token, a.uri, a.size, a.name, a.parent, a.hash, a.sessionFile)
            JSObject().apply {
                put("id", done.id)
                put("md5", done.md5)
            }
        }
    }

    /** Replaces the list the upload job works through; null stops it. */
    @Command
    fun setUploadQueue(invoke: Invoke) {
        val a = invoke.parseArgs(UploadQueueArgs::class.java)
        runOn(worker, invoke) {
            UploadQueue.set(activity.applicationContext, a.queue, a.mobileData)
            JSObject()
        }
    }

    @Command
    fun driveDownload(invoke: Invoke) {
        val a = invoke.parseArgs(DriveDownloadArgs::class.java)
        runOn(transfers, invoke) {
            DriveTransfer.download(a.token, a.fileId, a.size, a.part)
            JSObject()
        }
    }

    @Command
    fun deviceState(invoke: Invoke) {
        invoke.resolve(JSObject().apply {
            put("metered", DriveTransfer.metered(activity))
            put("freeBytes", DriveTransfer.freeBytes())
        })
    }

    /** Volume down turns to the next page, volume up to the previous one. */
    fun onVolumeKey(next: Boolean) {
        trigger("volumeKey", JSObject().apply { put("next", next) })
    }

    @Command
    fun setReaderMode(invoke: Invoke) {
        val args = invoke.parseArgs(ReaderModeArgs::class.java)
        val orientation = when (args.orientation) {
            "auto" -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
            // Either side up, for whichever hand holds the phone.
            "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            else -> return invoke.reject("Unknown orientation: ${args.orientation}")
        }
        activity.runOnUiThread {
            val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            if (args.keepAwake) activity.window.addFlags(flag)
            else activity.window.clearFlags(flag)
            volumeKeyTarget = if (args.volumeKeys) this else null
            activity.requestedOrientation = orientation
            invoke.resolve()
        }
    }

    /** An access token for Drive, or null when the user has not agreed yet
     *  and the call was not interactive. Interactive calls show Google's
     *  account and consent screens when needed. */
    @Command
    fun googleAuthorize(invoke: Invoke) {
        val args = invoke.parseArgs(AuthorizeArgs::class.java)
        GoogleAuth.client(activity).authorize(GoogleAuth.request(args.books, args.account))
            .addOnSuccessListener { result ->
                val pending = result.pendingIntent
                when {
                    result.accessToken != null && !GoogleAuth.hasDriveScope(result) ->
                        invoke.reject(GoogleAuth.SCOPE_MISSING)
                    result.accessToken != null -> resolveToken(invoke, result.accessToken)
                    result.hasResolution() && args.interactive && pending != null ->
                        startIntentSenderForResult(
                            invoke,
                            IntentSenderRequest.Builder(pending.intentSender).build(),
                            "onGoogleAuthorized",
                        )
                    else -> resolveToken(invoke, null)
                }
            }
            .addOnFailureListener { e -> invoke.reject("Google sign-in failed: ${e.message}") }
    }

    @ActivityCallback
    fun onGoogleAuthorized(invoke: Invoke, result: ActivityResult) {
        if (result.resultCode != Activity.RESULT_OK) {
            invoke.reject("Sign-in cancelled.")
            return
        }
        val auth = try {
            GoogleAuth.client(activity).getAuthorizationResultFromIntent(result.data)
        } catch (e: ApiException) {
            invoke.reject("Google sign-in failed: ${e.message}")
            return
        }
        when {
            auth.accessToken == null -> invoke.reject("Google returned no access token. Try again.")
            !GoogleAuth.hasDriveScope(auth) -> invoke.reject(GoogleAuth.SCOPE_MISSING)
            else -> resolveToken(invoke, auth.accessToken)
        }
    }

    /** Android's account picker, for a switch: the chosen email, or null
     *  when the user backs out. */
    @Command
    fun googleChooseAccount(invoke: Invoke) {
        startActivityForResult(invoke, GoogleAuth.chooseIntent(), "onAccountChosen")
    }

    @ActivityCallback
    fun onAccountChosen(invoke: Invoke, result: ActivityResult) {
        val name = if (result.resultCode == Activity.RESULT_OK) {
            result.data?.getStringExtra(android.accounts.AccountManager.KEY_ACCOUNT_NAME)
        } else {
            null
        }
        invoke.resolve(JSObject().apply { put("account", name ?: JSONObject.NULL) })
    }

    private fun resolveToken(invoke: Invoke, token: String?) {
        invoke.resolve(JSObject().apply { put("accessToken", token ?: JSONObject.NULL) })
    }

    /** Drops a token from Play services' cache on sign-out. */
    @Command
    fun googleClearToken(invoke: Invoke) {
        val args = invoke.parseArgs(TokenArgs::class.java)
        GoogleAuth.client(activity).clearToken(GoogleAuth.clearRequest(args.token))
            .addOnSuccessListener { invoke.resolve() }
            .addOnFailureListener { e -> invoke.reject("Could not clear the token: ${e.message}") }
    }

    /** The newest release's android.json, as text; apk.ts reads it. */
    @Command
    fun checkApkUpdate(invoke: Invoke) {
        network.execute {
            try {
                invoke.resolve(JSObject().apply { put("json", ApkUpdater.fetchReleaseInfo()) })
            } catch (e: Exception) {
                invoke.reject("update check failed: ${e.message}")
            }
        }
    }

    /** Downloads the APK and opens Android's installer. Without the install
     *  permission it opens that setting instead and answers needsPermission. */
    @Command
    fun installApk(invoke: Invoke) {
        val args = invoke.parseArgs(ApkArgs::class.java)
        try {
            ApkUpdater.checkLink(args.url)
        } catch (e: IllegalArgumentException) {
            invoke.reject(e.message)
            return
        }
        if (!ApkUpdater.mayInstall(activity)) {
            activity.runOnUiThread { ApkUpdater.openInstallPermission(activity) }
            invoke.resolve(JSObject().apply { put("status", "needsPermission") })
            return
        }
        network.execute {
            try {
                val apk = ApkUpdater.download(activity, args.url) { percent ->
                    trigger("apkProgress", JSObject().apply { put("percent", percent) })
                }
                activity.runOnUiThread {
                    ApkUpdater.startInstall(activity, apk)
                    invoke.resolve(JSObject().apply { put("status", "installing") })
                }
            } catch (e: Exception) {
                invoke.reject("update download failed: ${e.message}")
            }
        }
    }

    /** A Google search for text selected in a book (see WebSheet), or
     *  Google's permissions page (see WebTab). */
    @Command
    fun openWeb(invoke: Invoke) {
        val args = invoke.parseArgs(WebArgs::class.java)
        activity.runOnUiThread {
            try {
                WebTab.checkLink(args.url)
                if (WebTab.isSearch(args.url)) WebSheet.open(activity, args.url)
                else WebTab.open(activity, args.url)
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message)
            }
        }
    }

    /** Pairs with a PC sharing its library (see SharedHosts). */
    @Command
    fun sharePair(invoke: Invoke) {
        val args = invoke.parseArgs(SharePairArgs::class.java)
        network.execute {
            try {
                val paired = SharedHosts.pair(activity, args.address, args.code)
                invoke.resolve(JSObject().apply {
                    put("url", paired.url)
                    put("fingerprint", paired.fingerprint)
                })
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    /** A catalog feed as text (see CatalogHttp). */
    @Command
    fun httpGet(invoke: Invoke) {
        val args = invoke.parseArgs(HttpGetArgs::class.java)
        SharedHosts.init(activity)
        network.execute {
            try {
                val text = CatalogHttp.getText(args.url)
                invoke.resolve(JSObject().apply {
                    put("url", text.url)
                    put("contentType", text.contentType)
                    put("body", text.body)
                })
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    /** A book from a catalog, saved into a library folder. */
    @Command
    fun downloadToTree(invoke: Invoke) {
        val args = invoke.parseArgs(TreeDownloadArgs::class.java)
        SharedHosts.init(activity)
        network.execute {
            try {
                val site = if (args.cookies) CatalogHttp.Site(args.userAgent) else null
                val saved = CatalogHttp.downloadToTree(activity, args.url, args.tree, args.name, site) { percent ->
                    trigger("downloadProgress", JSObject().apply {
                        put("url", args.url)
                        put("percent", percent)
                    })
                }
                invoke.resolve(JSObject().apply {
                    put("name", saved.name)
                    put("uri", saved.uri)
                })
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    /** The Internet tab's events: the page shows the address and title,
     *  and saves downloads through Rust (internet_download). */
    private val siteEvents = object : SiteView.Events {
        override fun page(url: String?, title: String?) {
            trigger("sitePage", JSObject().apply {
                if (url != null) put("url", url)
                if (title != null) put("title", title)
            })
        }

        override fun download(url: String, userAgent: String, disposition: String?, mime: String?) {
            trigger("siteDownload", JSObject().apply {
                put("url", url)
                put("userAgent", userAgent)
                if (disposition != null) put("disposition", disposition)
                if (mime != null) put("mime", mime)
            })
        }
    }

    /** Runs `action` on the UI thread, where every WebView call belongs. */
    private fun onUi(invoke: Invoke, action: () -> JSObject?) {
        activity.runOnUiThread {
            try {
                val answer = action()
                if (answer == null) invoke.resolve() else invoke.resolve(answer)
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    @Command
    fun openSite(invoke: Invoke) {
        val args = invoke.parseArgs(SiteArgs::class.java)
        onUi(invoke) { SiteView.open(activity, args.url, args.bounds.toBounds(), siteEvents); null }
    }

    @Command
    fun siteBounds(invoke: Invoke) {
        val args = invoke.parseArgs(SiteBoundsArgs::class.java)
        onUi(invoke) { SiteView.place(activity, args.toBounds()); null }
    }

    @Command
    fun siteVisible(invoke: Invoke) {
        val args = invoke.parseArgs(SiteVisibleArgs::class.java)
        onUi(invoke) { SiteView.setVisible(args.visible); null }
    }

    @Command
    fun siteBack(invoke: Invoke) {
        onUi(invoke) { JSObject().apply { put("wentBack", SiteView.back()) } }
    }

    @Command
    fun siteReload(invoke: Invoke) {
        onUi(invoke) { SiteView.reload(); null }
    }

    @Command
    fun siteInBrowser(invoke: Invoke) {
        onUi(invoke) {
            val url = SiteView.currentUrl() ?: throw IllegalStateException("no site is open")
            WebTab.open(activity, url)
            null
        }
    }

    @Command
    fun closeSite(invoke: Invoke) {
        onUi(invoke) { SiteView.close(); null }
    }

    /** MainActivity pads the content view clear of the system bars, so its
     *  background is what shows behind them. Match it to the page. */
    @Command
    fun setBars(invoke: Invoke) {
        val args = invoke.parseArgs(BarsArgs::class.java)
        val color = try {
            Color.parseColor(args.color)
        } catch (e: IllegalArgumentException) {
            invoke.reject("not a color: ${args.color}")
            return
        }
        activity.runOnUiThread {
            activity.findViewById<View>(android.R.id.content).setBackgroundColor(color)
            WindowCompat.getInsetsController(activity.window, activity.window.decorView).apply {
                isAppearanceLightStatusBars = args.light
                isAppearanceLightNavigationBars = args.light
            }
            invoke.resolve()
        }
    }

    @Command
    fun pickFolder(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        startActivityForResult(invoke, intent, "onFolderPicked")
    }

    /**
     * First launch: makes a folder in shared storage, such as
     * Documents/Readmax, and opens the picker inside it, so keeping it takes
     * "Use this folder" and "Allow". Scoped storage still lets an app make
     * folders in Documents. If that fails, the picker opens at its default
     * place, where its own New folder works.
     */
    @Command
    fun pickFolderIn(invoke: Invoke) {
        val path = invoke.parseArgs(StartInArgs::class.java).startIn
        @Suppress("DEPRECATION") // Only to make the folder; access goes through the picker.
        val dir = File(Environment.getExternalStorageDirectory(), path)
        val made = dir.isDirectory || dir.mkdirs()
        if (!made) Log.w("Readmax", "SETUP could not make $path; opening the picker at its default")
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            if (made) {
                val start = DocumentsContract.buildDocumentUri(
                    "com.android.externalstorage.documents", "primary:$path")
                putExtra(DocumentsContract.EXTRA_INITIAL_URI, start)
            }
        }
        startActivityForResult(invoke, intent, "onFolderPicked")
    }

    @ActivityCallback
    fun onFolderPicked(invoke: Invoke, result: ActivityResult) = keepPicked(invoke, result)

    /**
     * Folders picked before 0.4.13 kept read access only. This opens the
     * picker at the same folder so the user can allow writing in place.
     * Answers granted false when the user cancels or picks another folder;
     * a different pick is not kept.
     */
    @Command
    fun grantWrite(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(args.uri))
        }
        startActivityForResult(invoke, intent, "onWriteGranted")
    }

    @ActivityCallback
    fun onWriteGranted(invoke: Invoke, result: ActivityResult) {
        val want = Uri.parse(invoke.parseArgs(UriArgs::class.java).uri)
        val got = result.data?.data
        val flags = grantFlags(result)
        val granted = result.resultCode == Activity.RESULT_OK && got != null &&
            sameTree(want, got) && (flags and Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0
        // Keep the grant on the URI the library stores, so later checks match.
        if (granted) activity.contentResolver.takePersistableUriPermission(want, flags)
        invoke.resolve(JSObject().apply { put("granted", granted) })
    }

    /** The picker may spell the same tree's URI differently; compare by id. */
    private fun sameTree(a: Uri, b: Uri): Boolean = try {
        a.authority == b.authority &&
            DocumentsContract.getTreeDocumentId(a) == DocumentsContract.getTreeDocumentId(b)
    } catch (e: IllegalArgumentException) {
        false
    }

    /** One or more books to add. OPEN_DOCUMENT, unlike GET_CONTENT, can
     *  grant lasting access, kept for each so they open after a restart. */
    @Command
    fun pickBooks(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            // Providers label CBZ files inconsistently, so zip and the
            // generic binary type stay in; Rust rejects other formats by name.
            putExtra(Intent.EXTRA_MIME_TYPES, BOOK_TYPES)
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }
        startActivityForResult(invoke, intent, "onBooksPicked")
    }

    @ActivityCallback
    fun onBooksPicked(invoke: Invoke, result: ActivityResult) {
        val uris = JSArray()
        val data = result.data
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            val clip = data.clipData
            val picked = if (clip != null) {
                (0 until clip.itemCount).map { clip.getItemAt(it).uri }
            } else {
                listOfNotNull(data.data)
            }
            for (uri in picked) {
                activity.contentResolver.takePersistableUriPermission(uri, grantFlags(result))
                uris.put(uri.toString())
            }
        }
        invoke.resolve(JSObject().apply { put("uris", uris) })
    }

    /** One font file. Rust copies it straight away, so this takes no lasting
     *  grant: Android caps how many an app may hold. */
    @Command
    fun pickFont(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            // Providers label fonts many ways; Rust checks the file itself.
            putExtra(Intent.EXTRA_MIME_TYPES, FONT_TYPES)
        }
        startActivityForResult(invoke, intent, "onFontPicked")
    }

    @ActivityCallback
    fun onFontPicked(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        invoke.resolve(JSObject().apply {
            put("uri", if (result.resultCode == Activity.RESULT_OK && uri != null) uri.toString() else JSONObject.NULL)
        })
    }

    /** Read, plus write when the picker granted it: a folder tree grants
     *  both, so catalogs can save into it; a single file grants read. */
    private fun grantFlags(result: ActivityResult): Int =
        Intent.FLAG_GRANT_READ_URI_PERMISSION or
            ((result.data?.flags ?: 0) and Intent.FLAG_GRANT_WRITE_URI_PERMISSION)

    /** Resolves with the picked URI, keeping access to it after restarts. */
    private fun keepPicked(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            invoke.resolve(JSObject().apply { put("uri", JSONObject.NULL) })
            return
        }
        activity.contentResolver.takePersistableUriPermission(uri, grantFlags(result))
        invoke.resolve(JSObject().apply { put("uri", uri.toString()) })
    }

    /** The children of one folder: the picked tree itself, or a folder under it. */
    @Command
    fun listDir(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        worker.execute {
            try {
                val dir = Uri.parse(args.uri)
                val dirId = if (DocumentsContract.isDocumentUri(activity, dir)) {
                    DocumentsContract.getDocumentId(dir)
                } else {
                    DocumentsContract.getTreeDocumentId(dir)
                }
                val children = DocumentsContract.buildChildDocumentsUriUsingTree(dir, dirId)
                val entries = JSArray()
                activity.contentResolver.query(children, COLUMNS, null, null, null)?.use { c ->
                    while (c.moveToNext()) {
                        val id = c.getString(0)
                        entries.put(JSObject().apply {
                            put("uri", DocumentsContract.buildDocumentUriUsingTree(dir, id).toString())
                            put("name", c.getString(1) ?: id)
                            put("isDir", c.getString(2) == Document.MIME_TYPE_DIR)
                            put("size", if (c.isNull(3)) 0L else c.getLong(3))
                            put("mtime", if (c.isNull(4)) 0L else c.getLong(4))
                        })
                    }
                } ?: throw IllegalStateException("Provider returned no cursor for $children")
                invoke.resolve(JSObject().apply { put("entries", entries) })
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    /**
     * Opens a document read-only and hands its file descriptor to Rust, which
     * owns and closes it. A missing file is rejected with a "not found:" prefix
     * so Rust can tell it from a lost permission.
     */
    @Command
    fun openFile(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        worker.execute {
            try {
                val pfd = activity.contentResolver.openFileDescriptor(Uri.parse(args.uri), "r")
                    ?: throw IllegalStateException("Provider returned no file for ${args.uri}")
                invoke.resolve(JSObject().apply { put("fd", pfd.detachFd()) })
            } catch (e: FileNotFoundException) {
                invoke.reject("not found: ${e.message}")
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    /**
     * Name, size and date of one document. Any provider answers the
     * OpenableColumns; LAST_MODIFIED only comes from document providers.
     */
    @Command
    fun statFile(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        worker.execute {
            try {
                val uri = Uri.parse(args.uri)
                activity.contentResolver.query(uri, null, null, null, null)?.use { c ->
                    if (!c.moveToFirst()) throw FileNotFoundException(args.uri)
                    fun column(name: String): Int? =
                        c.getColumnIndex(name).takeIf { it >= 0 && !c.isNull(it) }
                    invoke.resolve(JSObject().apply {
                        put("uri", args.uri)
                        put("name", column(OpenableColumns.DISPLAY_NAME)?.let { c.getString(it) }
                            ?: uri.lastPathSegment ?: "")
                        put("isDir", column(Document.COLUMN_MIME_TYPE)
                            ?.let { c.getString(it) == Document.MIME_TYPE_DIR } ?: false)
                        put("size", column(OpenableColumns.SIZE)?.let { c.getLong(it) } ?: 0L)
                        put("mtime", column(Document.COLUMN_LAST_MODIFIED)?.let { c.getLong(it) } ?: 0L)
                    })
                } ?: throw IllegalStateException("Provider returned no cursor for $uri")
            } catch (e: FileNotFoundException) {
                invoke.reject("not found: ${e.message}")
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    @Command
    fun releaseFolder(invoke: Invoke) {
        val args = invoke.parseArgs(UriArgs::class.java)
        try {
            val uri = Uri.parse(args.uri)
            // Release what is held: folders picked before 0.4.13 have read only.
            val held = activity.contentResolver.persistedUriPermissions.find { it.uri == uri }
            val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or
                (if (held?.isWritePermission == true) Intent.FLAG_GRANT_WRITE_URI_PERMISSION else 0)
            activity.contentResolver.releasePersistableUriPermission(uri, flags)
            invoke.resolve(JSObject())
        } catch (e: Exception) {
            invoke.reject(e.message ?: e.toString())
        }
    }

    @Command
    fun listTree(invoke: Invoke) {
        val args = invoke.parseArgs(ListTreeArgs::class.java)
        worker.execute {
            try {
                val tree = Uri.parse(args.uri)
                val start = SystemClock.elapsedRealtimeNanos()
                val counts = when (args.method) {
                    "documentFile" -> TreeLister.withDocumentFile(activity, tree)
                    "documentsContract" -> TreeLister.withDocumentsContract(activity.contentResolver, tree)
                    else -> throw IllegalArgumentException("Unknown list method: ${args.method}")
                }
                val elapsedMs = (SystemClock.elapsedRealtimeNanos() - start) / 1_000_000.0
                invoke.resolve(JSObject().apply {
                    put("files", counts.files)
                    put("folders", counts.folders)
                    put("elapsedMs", elapsedMs)
                })
            } catch (e: Exception) {
                invoke.reject(e.message ?: e.toString())
            }
        }
    }

    companion object {
        /** Set while the reader takes the volume keys. MainActivity hands
         *  them here instead of changing the volume. */
        @Volatile
        var volumeKeyTarget: LibraryPlugin? = null

        private val BOOK_TYPES = arrayOf(
            "application/epub+zip",
            "application/pdf",
            "application/vnd.comicbook+zip",
            "application/x-cbz",
            "application/x-mobipocket-ebook",
            "application/vnd.amazon.ebook",
            "application/x-fictionbook+xml",
            "application/x-fictionbook",
            "application/x-zip-compressed-fb2",
            "text/xml",
            "application/zip",
            "application/octet-stream",
        )

        private val FONT_TYPES = arrayOf(
            "font/ttf",
            "font/otf",
            "font/sfnt",
            "application/x-font-ttf",
            "application/x-font-otf",
            "application/vnd.ms-opentype",
            "application/font-sfnt",
            "application/octet-stream",
        )

        private val COLUMNS = arrayOf(
            Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_MIME_TYPE,
            Document.COLUMN_SIZE,
            Document.COLUMN_LAST_MODIFIED,
        )
    }
}
