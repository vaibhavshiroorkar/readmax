package com.readmax.library

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Bitmap
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout

/**
 * The Internet tab on Android: a site in a plain WebView laid over the app,
 * in the space under the page's own bar. Tauri keeps one web view per
 * activity, so this one is Readmax's own (design note, 2026-12-13 website
 * sources). It loads untrusted pages, so it gets no JavaScript interface,
 * no file or content access, and loads http and https only. Downloads are
 * not saved here: they go back to the page, and Rust names and saves them.
 */
object SiteView {
    interface Events {
        fun page(url: String?, title: String?)
        fun download(url: String, userAgent: String, disposition: String?, mime: String?)
    }

    class Bounds(val x: Double, val y: Double, val width: Double, val height: Double)

    private var view: WebView? = null

    private fun isWeb(url: String): Boolean {
        val lower = url.lowercase()
        return lower.startsWith("https://") || lower.startsWith("http://")
    }

    /** The page measures in CSS pixels; Android's WebView makes one a dp. */
    private fun params(activity: Activity, b: Bounds): FrameLayout.LayoutParams {
        val density = activity.resources.displayMetrics.density
        fun px(v: Double) = Math.round(v * density).toInt()
        return FrameLayout.LayoutParams(px(b.width).coerceAtLeast(1), px(b.height).coerceAtLeast(1)).apply {
            leftMargin = px(b.x)
            topMargin = px(b.y)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun create(activity: Activity, events: Events): WebView =
        WebView(activity).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            // A link that opens a new window loads here instead.
            settings.setSupportMultipleWindows(false)
            settings.javaScriptCanOpenWindowsAutomatically = true
            // Captcha and login frames come from other hosts.
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                    !isWeb(request.url.toString())

                override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                    events.page(url, null)
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onReceivedTitle(view: WebView, title: String?) {
                    events.page(null, title)
                }
            }
            setDownloadListener { url, userAgent, disposition, mime, _ ->
                if (isWeb(url)) events.download(url, userAgent, disposition, mime)
            }
        }

    /** UI thread only, like every call below. */
    fun open(activity: Activity, url: String, bounds: Bounds, events: Events) {
        if (!isWeb(url)) throw IllegalArgumentException("not a web link: $url")
        val web = view ?: create(activity, events).also { created ->
            activity.findViewById<ViewGroup>(android.R.id.content)
                .addView(created, params(activity, bounds))
            view = created
        }
        web.layoutParams = params(activity, bounds)
        web.visibility = android.view.View.VISIBLE
        web.loadUrl(url)
    }

    fun place(activity: Activity, bounds: Bounds) {
        view?.layoutParams = params(activity, bounds)
    }

    fun setVisible(visible: Boolean) {
        view?.visibility = if (visible) android.view.View.VISIBLE else android.view.View.GONE
    }

    /** False on the site's first page: the page then closes the site. */
    fun back(): Boolean {
        val web = view ?: return false
        if (!web.canGoBack()) return false
        web.goBack()
        return true
    }

    /** The address the site shows now, http or https only. */
    fun currentUrl(): String? = view?.url?.takeIf(::isWeb)

    fun reload() {
        view?.reload()
    }

    fun close() {
        val web = view ?: return
        view = null
        (web.parent as? ViewGroup)?.removeView(web)
        web.destroy()
    }
}
