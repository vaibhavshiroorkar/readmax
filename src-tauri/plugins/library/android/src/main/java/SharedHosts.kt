package com.readmax.library

import android.content.Context
import android.content.SharedPreferences
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.X509TrustManager

/**
 * PCs paired through Share my library. Each is "host:port" -> the SHA-256
 * of its self-signed certificate and the token it gave us. A paired host is
 * trusted by that pin alone (no CA, no host name), so a changed certificate
 * fails until the user pairs again. See
 * docs/superpowers/specs/2026-12-14-share-my-library-design.md.
 */
object SharedHosts {
    private const val PREFS = "readmax.share"
    private lateinit var prefs: SharedPreferences

    fun init(context: Context) {
        if (!::prefs.isInitialized) prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    }

    private fun key(url: URL) = "${url.host}:${if (url.port == -1) url.defaultPort else url.port}"

    /** Pins and signs `conn` when its host is paired. */
    fun prepare(conn: HttpURLConnection) {
        if (!::prefs.isInitialized || conn !is HttpsURLConnection) return
        val saved = prefs.getString(key(conn.url), null) ?: return
        val (pin, token) = saved.split('|', limit = 2)
        conn.sslSocketFactory = pinnedFactory(pin)
        conn.hostnameVerifier = javax.net.ssl.HostnameVerifier { _, _ -> true }
        conn.setRequestProperty("Authorization", "Bearer $token")
    }

    private fun sha256(cert: X509Certificate) =
        MessageDigest.getInstance("SHA-256").digest(cert.encoded).joinToString("") { "%02x".format(it) }

    /** Accepts the one certificate whose SHA-256 is `pin`; with null, any
     *  certificate, recording what it saw in `seen` (first pairing). */
    private class PinTrust(private val pin: String?) : X509TrustManager {
        var seen: String? = null
        override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
            val got = sha256(chain.first())
            seen = got
            if (pin != null && got != pin) throw CertificateException("this PC's certificate changed: pair again")
        }
        override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) =
            throw CertificateException("no client certificates")
        override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
    }

    private fun factory(trust: X509TrustManager): SSLSocketFactory =
        SSLContext.getInstance("TLS").apply { init(null, arrayOf(trust), null) }.socketFactory

    private fun pinnedFactory(pin: String) = factory(PinTrust(pin))

    class Paired(val url: String, val fingerprint: String)

    /**
     * Trades the 6-digit code for a token. The certificate is trusted on
     * first use: the user checks that the fingerprint start shown here
     * matches the PC's screen.
     */
    fun pair(context: Context, address: String, code: String): Paired {
        init(context)
        val base = URL("https://${address.trim().removePrefix("https://").trimEnd('/')}")
        val trust = PinTrust(null)
        val conn = (URL(base, "/pair").openConnection() as HttpsURLConnection).apply {
            sslSocketFactory = factory(trust)
            hostnameVerifier = javax.net.ssl.HostnameVerifier { _, _ -> true }
            connectTimeout = 10_000
            readTimeout = 10_000
            requestMethod = "POST"
            doOutput = true
        }
        try {
            conn.outputStream.use { it.write(code.trim().toByteArray()) }
            when (val status = conn.responseCode) {
                200 -> {}
                403 -> throw IllegalStateException("Wrong code.")
                410 -> throw IllegalStateException("The code expired. Show a new one on the PC.")
                429 -> throw IllegalStateException("Too many wrong codes. Show a new one on the PC.")
                else -> throw IllegalStateException("The PC answered HTTP $status.")
            }
            val token = conn.inputStream.use { String(it.readBytes(), Charsets.UTF_8) }.trim()
            val pin = trust.seen ?: throw IllegalStateException("no certificate seen")
            prefs.edit().putString(key(base), "$pin|$token").apply()
            return Paired(URL(base, "/opds").toString(), pin)
        } finally {
            conn.disconnect()
        }
    }
}
