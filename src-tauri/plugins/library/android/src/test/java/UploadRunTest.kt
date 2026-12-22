package com.readmax.library

import java.io.FileNotFoundException
import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UploadRunTest {
    private val gib = 1024L * 1024 * 1024

    private inner class Fake(vararg hashes: String, val size: Long = 10) : UploadRun.Steps {
        val queue = hashes.toMutableList()
        val log = mutableListOf<String>()
        var tokens = ArrayDeque(List(20) { "t$it" })
        var free: Long? = null
        var stopAfter = Int.MAX_VALUE
        var onUpload: (String, String) -> Unit = { _, _ -> }

        override fun next(skip: Set<String>) =
            queue.firstOrNull { it !in skip }?.let { QueuedBook(it, "uri", size, it, "s") }
        override fun token() = tokens.firstOrNull()
        override fun forgetToken(token: String) { tokens.remove(token) }
        override fun freeInDrive(token: String) = free
        override fun upload(token: String, book: QueuedBook) = onUpload(token, book.hash)
        override fun done(book: QueuedBook) { queue.remove(book.hash); log += book.hash }
        override fun failed(book: QueuedBook, why: Exception) {}
        override fun stopped() = log.size >= stopAfter
    }

    private fun refused(status: Int, reason: String = "") = DriveTransfer.Refused(status, reason, "no")

    @Test
    fun uploadsTheWholeListAndEnds() {
        val f = Fake("a", "b")
        assertFalse(UploadRun(f).run())
        assertEquals(listOf("a", "b"), f.log)
    }

    @Test
    fun aLostNetworkKeepsTheBookForALaterRun() {
        val f = Fake("a", "b")
        f.onUpload = { _, h -> if (h == "b") throw IOException("gone") }
        assertTrue(UploadRun(f).run())
        assertEquals(listOf("b"), f.queue)
    }

    @Test
    fun aMissingFileDoesNotHoldTheOthersAndIsNotRetriedForever() {
        val f = Fake("a", "b")
        f.onUpload = { _, h -> if (h == "a") throw FileNotFoundException("a") }
        assertFalse(UploadRun(f).run())
        assertEquals(listOf("b"), f.log)
    }

    @Test
    fun anEndedTokenIsRenewedOnce() {
        val f = Fake("a")
        f.onUpload = { t, _ -> if (t == "t0") throw refused(401) }
        assertFalse(UploadRun(f).run())
        assertEquals(listOf("a"), f.log)
        val g = Fake("a")
        g.onUpload = { _, _ -> throw refused(401) }
        assertFalse(UploadRun(g).run())
        assertEquals(19, g.tokens.size)
    }

    @Test
    fun aBusyDriveIsAskedLaterAndAFullOneIsNot() {
        for (busy in listOf(refused(503), refused(429), refused(403, "userRateLimitExceeded"))) {
            val f = Fake("a")
            f.onUpload = { _, _ -> throw busy }
            assertTrue(UploadRun(f).run())
        }
        val f = Fake("a")
        f.onUpload = { _, _ -> throw refused(403, "storageQuotaExceeded") }
        assertFalse(UploadRun(f).run())
    }

    @Test
    fun leavesDriveItsReserve() {
        val f = Fake("a", size = 100)
        f.free = gib + 99
        assertFalse(UploadRun(f).run())
        assertTrue(f.log.isEmpty())
        f.free = gib + 100
        UploadRun(f).run()
        assertEquals(listOf("a"), f.log)
    }

    @Test
    fun withoutATokenItWaitsForTheOpenApp() {
        val f = Fake("a")
        f.tokens = ArrayDeque()
        assertFalse(UploadRun(f).run())
        assertTrue(f.log.isEmpty())
    }

    @Test
    fun stopsBetweenBooks() {
        val f = Fake("a", "b")
        f.stopAfter = 1
        assertTrue(UploadRun(f).run())
        assertEquals(listOf("b"), f.queue)
    }
}
