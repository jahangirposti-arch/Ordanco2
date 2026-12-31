package fm.folio.glass

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.RenderNode
import android.os.Build
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.uimanager.ReactPointerEventsView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import java.lang.ref.WeakReference

/**
 * What is behind the glass. It draws its children as any other view and keeps the drawing, which costs nothing: it is a list of what
 * to draw, not a picture, and the panes over it draw it again in their own place. What moves in it moves in them in the same frame.
 */
@SuppressLint("ViewConstructor")
class FolioGlassStage(context: Context, appContext: AppContext) : ExpoView(context, appContext), ReactPointerEventsView {
  internal val drawing = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) RenderNode("FolioGlassStage").apply { clipToBounds = false } else null

  /** By which the panes find it. */
  var name: String? = null
    set(value) {
      if (field == value) return
      leave()
      field = value
      if (isAttachedToWindow) enter()
    }

  /** Whether a touch on none of its children goes on to what is behind it. */
  var through = false

  override val pointerEvents: PointerEvents
    get() = if (through) PointerEvents.BOX_NONE else PointerEvents.AUTO

  init {
    clipChildren = false
    clipToPadding = false
  }

  // React Native gives every child its place: Android must not lay them out again as a column.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) =
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  override fun requestLayout() = Unit

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    enter()
  }

  override fun onDetachedFromWindow() {
    leave()
    super.onDetachedFromWindow()
  }

  override fun dispatchDraw(canvas: Canvas) {
    // A picture of the view (react-native-view-shot) is drawn without the graphics card, which is the one that keeps drawings.
    if (drawing == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !canvas.isHardwareAccelerated) {
      super.dispatchDraw(canvas)
      return
    }
    drawing.setPosition(0, 0, width, height)
    val inner = drawing.beginRecording(width, height)
    try {
      super.dispatchDraw(inner)
    } finally {
      drawing.endRecording()
    }
    canvas.drawRenderNode(drawing)
  }

  private fun enter() {
    name?.let { stages[it] = WeakReference(this) }
  }

  private fun leave() {
    name?.let { if (stages[it]?.get() === this) stages.remove(it) }
  }

  internal companion object {
    private val stages = HashMap<String, WeakReference<FolioGlassStage>>()

    fun named(name: String): FolioGlassStage? = stages[name]?.get()
  }
}
