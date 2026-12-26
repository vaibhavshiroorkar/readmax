package com.readmax.library

import android.app.Activity
import android.app.ActivityOptions
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import androidx.browser.customtabs.CustomTabsIntent
import kotlin.math.max

/**
 * A Google search in a Chrome sheet over the open book (a partial Custom
 * Tab): from the bottom, or from the side on a wide screen. A browser that
 * does not know partial tabs opens the full tab instead.
 */
object WebSheet {
    /** Below 0x10000: the numbers above belong to AndroidX. */
    private const val REQUEST = 0x5EA7
    private const val CORNER_DP = 16

    /** Catches a tap on the book while the sheet is up. */
    private var shield: View? = null

    fun open(activity: Activity, url: String) {
        // The long side is the height of an upright phone and the width of
        // one on its side, so the sheet also fits after a turn.
        val screen = activity.resources.displayMetrics
        val longSide = max(screen.widthPixels, screen.heightPixels)
        val intent = CustomTabsIntent.Builder()
            .setShowTitle(true)
            // Chrome raises it to half the screen when this comes out lower.
            .setInitialActivityHeightPx(longSide / 2, CustomTabsIntent.ACTIVITY_HEIGHT_ADJUSTABLE)
            .setInitialActivityWidthPx(longSide * 45 / 100)
            .setActivitySideSheetBreakpointDp(
                sideSheetFrom(activity.resources.configuration.smallestScreenWidthDp))
            .setToolbarCornerRadiusDp(CORNER_DP)
            // Leaves the book undimmed, and its taps to the shield.
            .setBackgroundInteractionEnabled(true)
            .build()
            .intent
            .setData(Uri.parse(url))
        try {
            // Chrome shows a partial tab only when launched for a result.
            @Suppress("DEPRECATION") // No result is wanted, only the request to close it by.
            activity.startActivityForResult(intent, REQUEST, passTapsThrough())
        } catch (e: ActivityNotFoundException) {
            throw IllegalStateException("no browser to open $url", e)
        }
        raiseShield(activity)
    }

    /** Readmax is in front again: the sheet is gone. */
    fun closed() {
        shield?.let { (it.parent as? ViewGroup)?.removeView(it) }
        shield = null
    }

    /** The screen width in dp from which the sheet comes from the side. An
     *  upright tablet keeps the bottom sheet. */
    fun sideSheetFrom(smallestWidthDp: Int): Int = if (smallestWidthDp < 600) 600 else 840

    /** From Android 16 a tap beside another app's window is dropped unless the
     *  app below asked for it. Here only the shield can receive it. */
    private fun passTapsThrough(): Bundle? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.BAKLAVA) return null
        return ActivityOptions.makeBasic().apply { setAllowPassThroughOnTouchOutside(true) }.toBundle()
    }

    private fun close(activity: Activity) {
        activity.finishActivity(REQUEST)
        // An older Chrome (seen on 113) hands its tab on without the request,
        // so nothing closes above. Returning to this activity clears what is
        // on top of it. Android 15 restricts that, but a new Chrome is likely.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM)
            activity.startActivity(
                Intent(activity, activity.javaClass)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    }

    private fun raiseShield(activity: Activity) {
        closed()
        val view = View(activity).apply {
            contentDescription = "Close Google"
            setOnClickListener { close(activity) }
        }
        activity.findViewById<ViewGroup>(android.R.id.content).addView(
            view,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        shield = view
    }
}
