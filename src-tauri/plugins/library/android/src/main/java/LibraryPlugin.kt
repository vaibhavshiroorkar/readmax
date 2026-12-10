package com.readmax.library

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.util.concurrent.Executors

@InvokeArg
class ListTreeArgs {
    lateinit var uri: String
    lateinit var method: String
}

@TauriPlugin
class LibraryPlugin(private val activity: Activity) : Plugin(activity) {
    // Folder walks do many provider queries; keep them off the UI thread.
    private val worker = Executors.newSingleThreadExecutor()

    @Command
    fun pickFolder(invoke: Invoke) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
        startActivityForResult(invoke, intent, "onFolderPicked")
    }

    @ActivityCallback
    fun onFolderPicked(invoke: Invoke, result: ActivityResult) {
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            invoke.reject("Folder picker was cancelled")
            return
        }
        // Keep read access after restarts, for this tree only.
        activity.contentResolver.takePersistableUriPermission(
            uri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION,
        )
        invoke.resolve(JSObject().apply { put("uri", uri.toString()) })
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
}
