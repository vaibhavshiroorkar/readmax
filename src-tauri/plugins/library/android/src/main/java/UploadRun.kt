package com.readmax.library

import java.io.FileNotFoundException
import java.io.IOException

/** One book for the upload job, as Rust listed it (book_sync/queue.rs). */
class QueuedBook(
    val hash: String,
    val uri: String,
    val size: Long,
    val name: String,
    val sessionFile: String,
)

/**
 * What one run of the upload job does with its list. Kept free of Android,
 * so UploadRunTest covers each way a run can end.
 */
class UploadRun(private val steps: Steps) {
    interface Steps {
        /** The next book not in `skip`. Read anew each time: the open app may
         *  have replaced the list. */
        fun next(skip: Set<String>): QueuedBook?
        /** Null when Google wants a screen, which a job cannot show. */
        fun token(): String?
        fun forgetToken(token: String)
        fun freeInDrive(token: String): Long?
        fun upload(token: String, book: QueuedBook)
        fun done(book: QueuedBook)
        fun failed(book: QueuedBook, why: Exception)
        fun stopped(): Boolean
    }

    /** True: run again later. False: done, or it needs the open app. */
    fun run(): Boolean {
        val skip = mutableSetOf<String>()
        var tokenRenewed = false
        while (!steps.stopped()) {
            val book = steps.next(skip) ?: return false
            var token: String? = null
            try {
                token = steps.token() ?: return false
                val free = steps.freeInDrive(token)
                if (free != null && free - book.size < DRIVE_RESERVE) {
                    skip += book.hash
                    continue
                }
                steps.upload(token, book)
                steps.done(book)
            } catch (e: DriveTransfer.Refused) {
                steps.failed(book, e)
                when {
                    e.status == 401 && !tokenRenewed && token != null -> {
                        steps.forgetToken(token)
                        tokenRenewed = true
                    }
                    e.status == 401 -> return false
                    e.status == 429 || e.status >= 500 || e.reason in BUSY -> return true
                    else -> skip += book.hash
                }
            } catch (e: FileNotFoundException) {
                // Moved or deleted: the next book sync makes a new list.
                steps.failed(book, e)
                skip += book.hash
            } catch (e: IOException) {
                // The network went, or Android stopped the job.
                steps.failed(book, e)
                return true
            } catch (e: Exception) {
                steps.failed(book, e)
                skip += book.hash
            }
        }
        return true
    }

    companion object {
        /** As in bookSync.ts: uploads leave this much of the account free. */
        const val DRIVE_RESERVE = 1024L * 1024 * 1024
        /** Drive's words for "slow down", sent with a 403. */
        private val BUSY = setOf("rateLimitExceeded", "userRateLimitExceeded")
    }
}
