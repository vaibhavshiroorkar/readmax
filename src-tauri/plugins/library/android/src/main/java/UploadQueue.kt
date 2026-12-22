package com.readmax.library

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.os.Build
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * The upload job's list, a file each book sync replaces, and the job's
 * schedule. Not in a backup: another phone has other files.
 */
object UploadQueue {
    private const val JOB_ID = 4101
    private const val RETRY_MS = 5 * 60_000L

    class Queue(
        val account: String?,
        val folder: String,
        val books: List<QueuedBook>,
    )

    private fun file(context: Context) = File(context.noBackupFilesDir, "upload-queue.json")

    private fun jobs(context: Context) = context.getSystemService(JobScheduler::class.java)

    @Synchronized
    fun set(context: Context, json: String?, mobileData: Boolean) {
        if (json == null) return clear(context)
        write(context, json)
        val network = if (mobileData) JobInfo.NETWORK_TYPE_ANY else JobInfo.NETWORK_TYPE_UNMETERED
        // Scheduling again would stop a running job in the middle of a chunk.
        val same = pendingNetwork(context) == network
        if (UploadJob.running && same) return
        val job = JobInfo.Builder(JOB_ID, ComponentName(context, UploadJob::class.java))
            .setRequiredNetworkType(network)
            .setBackoffCriteria(RETRY_MS, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .setPersisted(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) job.setRequiresBatteryNotLow(true)
        if (jobs(context).schedule(job.build()) != JobScheduler.RESULT_SUCCESS)
            throw IllegalStateException("Android refused the upload job")
    }

    /** Deprecated for NetworkRequest, which needs Android 9. */
    @Suppress("DEPRECATION")
    private fun pendingNetwork(context: Context): Int? = jobs(context).getPendingJob(JOB_ID)?.networkType

    private fun clear(context: Context) {
        file(context).delete()
        jobs(context).cancel(JOB_ID)
    }

    /** Whole or not at all: the job may read after the app was killed here. */
    private fun write(context: Context, json: String) {
        val part = File(context.noBackupFilesDir, "upload-queue.part")
        part.writeText(json)
        if (!part.renameTo(file(context))) throw IllegalStateException("could not save the upload list")
    }

    @Synchronized
    fun load(context: Context): Queue? {
        val file = file(context)
        if (!file.exists()) return null
        val json = JSONObject(file.readText())
        val books = json.getJSONArray("books")
        return Queue(
            account = if (json.isNull("account")) null else json.getString("account"),
            folder = json.getString("folder"),
            books = (0 until books.length()).map { i ->
                val b = books.getJSONObject(i)
                QueuedBook(
                    b.getString("hash"), b.getString("uri"), b.getLong("size"),
                    b.getString("name"), b.getString("sessionFile"),
                )
            },
        )
    }

    @Synchronized
    fun remove(context: Context, hash: String) {
        val file = file(context)
        if (!file.exists()) return
        val json = JSONObject(file.readText())
        val books = json.getJSONArray("books")
        val left = (0 until books.length()).map { books.getJSONObject(it) }.filter { it.getString("hash") != hash }
        if (left.isEmpty()) file.delete()
        else write(context, json.put("books", JSONArray(left)).toString())
    }
}
