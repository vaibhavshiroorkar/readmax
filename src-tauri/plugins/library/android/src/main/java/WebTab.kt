package com.readmax.library

import android.app.Activity
import android.content.ActivityNotFoundException
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent

/**
 * Opens a Google search in a Chrome tab that slides over Readmax (Custom
 * Tabs), so Back returns to the book. Without a Custom Tabs browser the
 * same intent opens the default browser. Rust builds the link; the check
 * below keeps this from opening anything else.
 */
object WebTab {
    private const val SEARCH_PREFIX = "https://www.google.com/search?q="

    fun checkLink(url: String) {
        if (!url.startsWith(SEARCH_PREFIX))
            throw IllegalArgumentException("not a Google search: $url")
    }

    fun open(activity: Activity, url: String) {
        try {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(activity, Uri.parse(url))
        } catch (e: ActivityNotFoundException) {
            throw IllegalStateException("no browser to open the search", e)
        }
    }
}
