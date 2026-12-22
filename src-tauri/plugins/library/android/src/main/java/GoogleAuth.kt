package com.readmax.library

import android.accounts.Account
import android.accounts.AccountManager
import android.app.Activity
import android.content.Context
import android.content.Intent
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope

/**
 * Google sign-in on Android through Play services' AuthorizationClient.
 * Google matches the app by package name and signing key (the Android
 * OAuth clients in the Readmax Cloud project), so no client ID is needed
 * here, and Android keeps the grant: Readmax stores no token of its own.
 */
object GoogleAuth {
    /** Readmax's own hidden folder in the user's Drive; nothing else. */
    const val DRIVE_APPDATA = "https://www.googleapis.com/auth/drive.appdata"
    /** Book sync: the files Readmax makes in a Readmax folder in My Drive. */
    const val DRIVE_FILE = "https://www.googleapis.com/auth/drive.file"

    fun client(activity: Activity) = Identity.getAuthorizationClient(activity)

    /** For the upload job, which has no screen to ask on. */
    fun client(context: Context) = Identity.getAuthorizationClient(context)

    /** `account`: the Google account by email; null lets Play services
     *  choose, as at first sign-in. */
    fun request(books: Boolean, account: String?): AuthorizationRequest =
        AuthorizationRequest.builder()
            .setRequestedScopes(
                if (books) listOf(Scope(DRIVE_APPDATA), Scope(DRIVE_FILE))
                else listOf(Scope(DRIVE_APPDATA)),
            )
            .apply { if (account != null) setAccount(Account(account, GOOGLE)) }
            .build()

    const val GOOGLE = "com.google"

    /** Android's own account list, Google accounts only, shown even when
     *  there is one: a switch must let the user pick, or add, another.
     *  Choosing needs no permission (AccountManager docs). */
    fun chooseIntent(): Intent =
        AccountManager.newChooseAccountIntent(
            null, null, arrayOf(GOOGLE), null, null, null, null,
        )

    /** The consent screen lets people untick the scope; sync needs it. */
    fun hasDriveScope(result: AuthorizationResult): Boolean =
        result.grantedScopes.contains(DRIVE_APPDATA)

    fun clearRequest(token: String): ClearTokenRequest =
        ClearTokenRequest.builder().setToken(token).build()

    const val SCOPE_MISSING =
        "Readmax needs its own folder in your Google Drive to sync. Sign in again and leave that box ticked."
}
