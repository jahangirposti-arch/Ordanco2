package fm.folio.glass

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Matrix
import android.os.Build
import android.view.ViewTreeObserver
import androidx.annotation.RequiresApi
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.uimanager.ReactPointerEventsView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * A view that shows what is behind it: the stages it is told, drawn again exactly where they are. Android redraws them in every frame
 * by itself, so all there is to watch is whether this view has moved over them.
 */
@SuppressLint("ViewConstructor")
abstract class BehindView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext), ReactPointerEventsView, ViewTreeObserver.OnPreDrawListener {

  /** The names of the stages, from back to front. */
  var stages: List<String> = emptyList()
    set(value) {
      if (field == value) return
      field = value
      places.clear()
      invalidate()
    }

  /** A stage, and how to get from its place to this one's. */
  private class Place(val stage: FolioGlassStage) {
    val matrix = Matrix()
    val numbers = FloatArray(9)
  }

  private val places = ArrayList<Place>()
  private val toWindow = Matrix()
  private val fromWindow = Matrix()
  private val numbers = FloatArray(9)
  private var watched: ViewTreeObserver? = null

  override val pointerEvents = PointerEvents.NONE

  init {
    setWillNotDraw(false)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    watched = viewTreeObserver.also { it.addOnPreDrawListener(this) }
  }

  override fun onDetachedFromWindow() {
    watched?.let { if (it.isAlive) it.removeOnPreDrawListener(this) }
    viewTreeObserver.removeOnPreDrawListener(this)
    watched = null
    places.clear()
    super.onDetachedFromWindow()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    invalidate()
  }

  override fun onPreDraw(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && width > 0 && height > 0 && isShown && moved()) invalidate()
    return true
  }

  /** Finds the stages, in this same window, and where they are from here. Says whether anything of it has changed. */
  @RequiresApi(Build.VERSION_CODES.S)
  private fun moved(): Boolean {
    var changed = false
    val found = stages.mapNotNull { name -> FolioGlassStage.named(name)?.takeIf { it.isAttachedToWindow && it.rootView === rootView && !holdsThis(it) } }
    if (found.size != places.size || found.indices.any { found[it] !== places[it].stage }) {
      places.clear()
      found.mapTo(places) { Place(it) }
      changed = true
    }
    if (places.isEmpty()) return changed
    toWindow.reset()
    transformMatrixToGlobal(toWindow)
    // Shrunk to nothing there is no way back, and nothing to see.
    if (!toWindow.invert(fromWindow)) return changed
    for (place in places) {
      place.matrix.reset()
      place.stage.transformMatrixToGlobal(place.matrix)
      place.matrix.postConcat(fromWindow)
      place.matrix.getValues(numbers)
      if (!numbers.contentEquals(place.numbers)) {
        numbers.copyInto(place.numbers)
        changed = true
      }
    }
    return changed
  }

  // Glass that drew itself would never end.
  private fun holdsThis(stage: FolioGlassStage): Boolean {
    var above = parent
    while (above != null) {
      if (above === stage) return true
      above = above.parent
    }
    return false
  }

  /** Whether there is anything to see through. */
  protected val sees get() = places.isNotEmpty()

  /** Draws what is behind, in the coordinates of this view. */
  @RequiresApi(Build.VERSION_CODES.S)
  protected fun drawBehind(canvas: Canvas) {
    for (place in places) {
      val drawing = place.stage.drawing ?: continue
      if (!drawing.hasDisplayList()) continue
      canvas.save()
      canvas.concat(place.matrix)
      canvas.drawRenderNode(drawing)
      canvas.restore()
    }
  }

  protected val dp get() = resources.displayMetrics.density
}
