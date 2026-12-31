package fm.folio.glass

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Liquid Glass for Android, which has none of its own: the page is drawn a second time behind each pane, out of focus and bent at
 * the rim as by a lens. src/components/LiquidGlass.jsx is the only one that uses it.
 */
class FolioGlassModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FolioGlass")

    // 2: the page is seen through a lens (Android 13); 1: it is only out of focus (Android 12); 0: nothing is seen through it, be it
    // because a view cannot know what is behind it or because the phone has too little memory for it.
    Constant("level") {
      val phone = appContext.reactContext?.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
      when {
        phone?.isLowRamDevice == true -> 0
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> 2
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> 1
        else -> 0
      }
    }

    View(FolioGlassStage::class) {
      Name("FolioGlassStage")

      Prop("name") { view: FolioGlassStage, name: String? -> view.name = name }
      Prop("through") { view: FolioGlassStage, through: Boolean -> view.through = through }
    }

    View(FolioGlassView::class) {
      Name("FolioGlassView")

      Prop("stages") { view: FolioGlassView, names: List<String>? -> view.stages = names.orEmpty() }
      Prop("look") { view: FolioGlassView, look: GlassLook -> view.look = look }
      Prop("radius") { view: FolioGlassView, radius: Float -> view.radius = radius }
      Prop("lift") { view: FolioGlassView, lift: Float -> view.lift = lift }

      OnViewDidUpdateProps { view: FolioGlassView -> view.settle() }
    }

    View(FolioMistView::class) {
      Name("FolioMistView")

      Prop("stages") { view: FolioMistView, names: List<String>? -> view.stages = names.orEmpty() }
      Prop("look") { view: FolioMistView, look: MistLook -> view.look = look }

      OnViewDidUpdateProps { view: FolioMistView -> view.settle() }
    }
  }
}
