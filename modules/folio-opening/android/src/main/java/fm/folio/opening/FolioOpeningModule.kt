package fm.folio.opening

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The screen with the logo in the theme that was chosen (src/app/opening.js). From Android 12 the system draws it, and an app can
 * tell it which style to use the next times it opens (res/values): the system keeps it, also when the phone is turned off.
 * Before, it follows the light or dark of the phone (app.json, expo-splash-screen).
 */
class FolioOpeningModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FolioOpening")

    Function("remember") { look: String ->
      val style = styles[look]
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && style != null && activity != null) {
        activity.splashScreen.setSplashScreenTheme(style)
      }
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
