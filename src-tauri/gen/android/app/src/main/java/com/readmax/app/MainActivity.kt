package com.readmax.app

import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.readmax.library.LibraryPlugin

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    keepClearOfSystemBars(findViewById(android.R.id.content))
  }

  // While a book is open the reader may take the volume keys to turn pages.
  // The WebView never sees them, so they are caught here.
  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val target = LibraryPlugin.volumeKeyTarget
    val code = event.keyCode
    if (target != null && (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_UP)) {
      if (event.action == KeyEvent.ACTION_DOWN) target.onVolumeKey(code == KeyEvent.KEYCODE_VOLUME_DOWN)
      return true
    }
    return super.dispatchKeyEvent(event)
  }

  // Android 15+ draws apps edge to edge. WebViews older than 140 report wrong
  // env(safe-area-inset-*) values, so the insets are applied here as padding
  // instead of in CSS. The window background shows behind the bars.
  private fun keepClearOfSystemBars(content: View) {
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
      )
      val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime())
      view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, keyboard.bottom))
      WindowInsetsCompat.CONSUMED
    }
  }
}
