package fm.folio.opening

import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.ImageView
import androidx.core.view.WindowCompat
import com.facebook.react.bridge.ReactContext
import com.facebook.react.interfaces.ExtraWindowEventListener
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The screen with the logo in the theme that was chosen (src/app/opening.js). From Android 12 the system draws it, and an app can
 * tell it which style to use the next times it opens (res/values): the system keeps it, also when the phone is turned off.
 * Before, it follows the light or dark of the phone (app.json, expo-splash-screen).
 *
 * It also holds a picture of the screen over the app while it changes from one theme to another (src/app/themeFade.js), and has the
 * buttons at the foot of the screen in light or in dark as what is under them asks for (src/components/SystemBars.js).
 */
class FolioOpeningModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FolioOpening")

    OnCreate { (appContext.reactContext as? ReactContext)?.addExtraWindowEventListener(over) }

    OnDestroy { (appContext.reactContext as? ReactContext)?.removeExtraWindowEventListener(over) }

    Function("remember") { look: String ->
      val style = styles[look]
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && style != null && activity != null) {
        activity.splashScreen.setSplashScreenTheme(style)
      }
    }

    AsyncFunction("bars") { light: Boolean ->
      lightBars = light
      appContext.currentActivity?.window?.let { dress(it) }
      windows.forEach { dress(it) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("hold") { promise: Promise -> hold(promise) }.runOnQueue(Queues.MAIN)

    AsyncFunction("release") { duration: Double ->
      picture?.let { shown ->
        picture = null
        shown.animate().alpha(0f).setDuration(duration.toLong()).withEndAction { remove(shown) }
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }

  private var lightBars: Boolean? = null

  /** What is over the app in a window of its own, as the player is: the buttons follow the window that is in front. */
  private val windows = mutableSetOf<Window>()
  private val over = object : ExtraWindowEventListener {
    override fun onExtraWindowCreate(window: Window) {
      windows.add(window)
      dress(window)
    }

    override fun onExtraWindowDestroy(window: Window) {
      windows.remove(window)
    }
  }

  @Suppress("DEPRECATION")
  private fun dress(window: Window) {
    val light = lightBars ?: return
    // Before Android 10 the band under them is a colour of the window.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) window.navigationBarColor = Color.TRANSPARENT
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = !light
  }

  private var picture: View? = null

  private fun remove(view: View) {
    (view.parent as? ViewGroup)?.removeView(view)
  }

  /** The window as it is on the screen, glass and covers included: a drawing of the views would leave both out. */
  private fun hold(promise: Promise) {
    val activity = appContext.currentActivity
    val root = activity?.window?.decorView as? ViewGroup
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || root == null || root.width == 0 || root.height == 0) {
      promise.resolve(false)
      return
    }
    try {
      val bitmap = Bitmap.createBitmap(root.width, root.height, Bitmap.Config.ARGB_8888)
      PixelCopy.request(activity.window, bitmap, { result ->
        if (result == PixelCopy.SUCCESS && root.isAttachedToWindow) {
          val shown = ImageView(activity)
          shown.setImageBitmap(bitmap)
          shown.scaleType = ImageView.ScaleType.FIT_XY
          shown.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
          root.addView(shown, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
          picture?.let { remove(it) }
          picture = shown
          // One that is forgotten never stays over the app.
          shown.postDelayed({ remove(shown) }, 1500)
          promise.resolve(true)
        } else {
          promise.resolve(false)
        }
      }, Handler(Looper.getMainLooper()))
    } catch (error: Exception) {
      promise.resolve(false)
    } catch (error: OutOfMemoryError) {
      promise.resolve(false)
    }
  }

  private val styles = mapOf(
    "light" to R.style.FolioOpening_Light,
    "dark" to R.style.FolioOpening_Dark,
    "amoled" to R.style.FolioOpening_Amoled,
    "silver" to R.style.FolioOpening_Silver,
    "system-dark" to R.style.FolioOpening_SystemDark,
    "system-amoled" to R.style.FolioOpening_SystemAmoled,
    "system-silver" to R.style.FolioOpening_SystemSilver
  )
}
