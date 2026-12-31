package fm.folio.glass

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.view.animation.PathInterpolator
import androidx.annotation.RequiresApi
import androidx.core.graphics.ColorUtils
import expo.modules.kotlin.AppContext
import kotlin.math.ceil

// It is drawn a third of its size: what is out of focus needs no more, and it takes a ninth of the work.
private const val SMALL = 3f

/** The page going out of sight at the edge of the screen (Shaders.kt). Before Android 13, a gradient in the colour of the page. */
@SuppressLint("ViewConstructor")
class FolioMistView(context: Context, appContext: AppContext) : BehindView(context, appContext) {
  var look = MistLook()
    set(value) {
      field = value
      fresh = true
    }

  private var fresh = false
  private var shown: Blend? = null
  private var passing: ValueAnimator? = null
  private val node = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) RenderNode("FolioMistView") else null
  private val mist = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Mist() else null
  private val paint = Paint()

  fun settle() {
    if (!fresh) return
    fresh = false
    val to = Blend(floatArrayOf(look.blur, if (look.day) 1f else 0f, look.hold, look.limit), intArrayOf(look.tint, look.ground))
    val from = shown
    passing?.cancel()
    passing = null
    if (from == null || look.glide <= 0 || !isAttachedToWindow || from.same(to)) {
      shown = to
    } else {
      passing = ValueAnimator.ofFloat(0f, 1f).apply {
        duration = look.glide.toLong()
        interpolator = PathInterpolator(.4f, 0f, .2f, 1f)
        addUpdateListener {
          shown = from.towards(to, it.animatedFraction)
          this@FolioMistView.invalidate()
        }
        start()
      }
    }
    invalidate()
  }

  override fun onDetachedFromWindow() {
    passing?.end()
    passing = null
    super.onDetachedFromWindow()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val look = shown ?: return
    if (width == 0 || height == 0) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && canvas.isHardwareAccelerated && sees && node != null && mist != null) {
      through(canvas, node, mist, look)
      return
    }
    val tint = look.colors[0]
    val much = tint ushr 24
    val at = { part: Float -> ColorUtils.setAlphaComponent(tint, (much * part).toInt()) }
    val shades = intArrayOf(at(1f), at(.72f), at(.3f), at(0f))
    if (this.look.foot) shades.reverse()
    paint.shader = LinearGradient(0f, 0f, 0f, height.toFloat(), shades, floatArrayOf(0f, .34f, .7f, 1f), Shader.TileMode.CLAMP)
    canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
  }

  @RequiresApi(Build.VERSION_CODES.TIRAMISU)
  private fun through(canvas: Canvas, node: RenderNode, mist: Mist, look: Blend) {
    val wide = ceil(width / SMALL).toInt()
    val tall = ceil(height / SMALL).toInt()
    node.setPosition(0, 0, wide, tall)
    val inner = node.beginRecording()
    try {
      inner.drawColor(look.colors[1])
      inner.scale(1f / SMALL, 1f / SMALL)
      drawBehind(inner)
    } finally {
      node.endRecording()
    }
    node.setRenderEffect(mist.over(look, this.look.foot, wide, tall, dp / SMALL))
    canvas.save()
    canvas.scale(SMALL, SMALL)
    canvas.drawRenderNode(node)
    canvas.restore()
  }
}
