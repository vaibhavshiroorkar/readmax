package com.readmax.library

import android.app.Activity
import android.content.ActivityNotFoundException
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent

/**
 * Opens Google's permissions page, or a page of a site from the Internet
 * tab, in a Chrome tab that slides over Readmax (Custom Tabs), so Back
 * returns to Readmax. Without a Custom Tabs browser the same intent opens the
 * default browser. A Google search opens in a sheet instead (WebSheet). The
 * page never chooses the link: Rust builds the search, and a site's address
 * comes from SiteView itself.
 */
object WebTab {
    private const val PERMISSIONS_URL = "https://myaccount.google.com/permissions"
    private const val SEARCH_PREFIX = "https://www.google.com/search?q="

    fun isSearch(url: String) = url.startsWith(SEARCH_PREFIX)

    fun checkLink(url: String) {
        if (url != PERMISSIONS_URL && !isSearch(url))
            throw IllegalArgumentException("not a link Readmax opens: $url")
    }

    /** Callers check the link first: checkLink for Google, SiteView's
     *  own address for a site. */
    fun open(activity: Activity, url: String) {
        try {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(activity, Uri.parse(url))
        } catch (e: ActivityNotFoundException) {
            throw IllegalStateException("no browser to open $url", e)
        }
    }
}
