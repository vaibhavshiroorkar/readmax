package com.readmax.library

import android.app.job.JobParameters
import android.app.job.JobService
import android.content.Context
import android.util.Log
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.tasks.Tasks
import java.io.IOException
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/**
 * Finishes book sync's uploads with Readmax closed
 * (docs/superpowers/specs/2026-12-22-waiting-books-design.md). Android may
 * start this in a new process, without the page and without Rust.
 */
class UploadJob : JobService() {
    /** One per run: Android may reuse the service while an old run ends. */
    private var stop = AtomicBoolean(false)

    override fun onStartJob(params: JobParameters): Boolean {
        val stopped = AtomicBoolean(false)
        stop = stopped
        running = true
        thread(name = "readmax-uploads") {
            val again = try {
                UploadRun(JobSteps(applicationContext, stopped)).run()
            } catch (e: Exception) {
                Log.e(TAG, "the upload job failed", e)
                false
            }
            // A stopped run already answered in onStopJob.
            if (!stopped.get()) {
                running = false
                Log.i(TAG, if (again) "uploads wait for another run" else "uploads ended")
                jobFinished(params, again)
            }
        }
        return true
    }

    /** The network, the battery or the time ran out: go on another time. */
    override fun onStopJob(params: JobParameters): Boolean {
        stop.set(true)
        running = false
        return true
    }

    private class JobSteps(val context: Context, val stopped: AtomicBoolean) : UploadRun.Steps {
        override fun stopped() = stopped.get()

        override fun next(skip: Set<String>) =
            UploadQueue.load(context)?.books?.firstOrNull { it.hash !in skip }

        override fun token(): String? {
            val request = GoogleAuth.request(books = true, account = UploadQueue.load(context)?.account)
            val result = try {
                Tasks.await(GoogleAuth.client(context).authorize(request), TOKEN_WAIT_S, TimeUnit.SECONDS)
            } catch (e: TimeoutException) {
                throw IOException("Google gave no token in time", e)
            } catch (e: ExecutionException) {
                val cause = e.cause
                if (cause is ApiException && cause.statusCode in PASSING) throw IOException("no token now", cause)
                Log.w(TAG, "no token for the upload job", cause)
                return null
            }
            return result.accessToken
        }

        override fun forgetToken(token: String) {
            try {
                Tasks.await(
                    GoogleAuth.client(context).clearToken(GoogleAuth.clearRequest(token)),
                    TOKEN_WAIT_S, TimeUnit.SECONDS,
                )
            } catch (e: Exception) {
                Log.w(TAG, "could not drop an ended token", e)
            }
        }

        override fun freeInDrive(token: String) = DriveTransfer.freeInDrive(token)

        override fun upload(token: String, book: QueuedBook) {
            // Emptied by sign out or an account switch since next().
            val folder = UploadQueue.load(context)?.folder ?: throw DriveTransfer.Stopped()
            DriveTransfer.upload(
                context, token, book.uri, book.size, book.name, folder, book.hash,
                book.sessionFile, stopped::get,
            )
        }

        override fun done(book: QueuedBook) {
            Log.i(TAG, "uploaded ${book.hash}")
            UploadQueue.remove(context, book.hash)
        }

        override fun failed(book: QueuedBook, why: Exception) {
            Log.w(TAG, "${book.hash} not uploaded: ${why.message}")
        }
    }

    companion object {
        private const val TAG = "ReadmaxUploads"
        private const val TOKEN_WAIT_S = 30L
        private val PASSING = setOf(
            CommonStatusCodes.NETWORK_ERROR, CommonStatusCodes.INTERNAL_ERROR,
            CommonStatusCodes.TIMEOUT, CommonStatusCodes.INTERRUPTED,
        )

        @Volatile
        var running = false
            private set
    }
}
