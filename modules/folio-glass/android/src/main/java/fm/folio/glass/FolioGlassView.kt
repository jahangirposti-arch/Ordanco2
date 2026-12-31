package fm.folio.glass

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.view.animation.PathInterpolator
import androidx.annotation.RequiresApi
import androidx.core.graphics.ColorUtils
import expo.modules.kotlin.AppContext
import kotlin.math.ceil
import kotlin.math.min

/** Where each number and each colour of a pane is in its Blend. */
internal object Pane {
  const val DAY = 5
  const val HOLD = 6
  const val LIMIT = 7
  const val SHINE = 8
  const val ZOOM = 9
  const val TINT = 0
  const val RIM = 1
  const val GROUND = 2
  const val PLAIN = 3

  fun of(look: GlassLook) = Blend(
    floatArrayOf(look.blur, look.depth, look.bend, look.fringe, look.vivid, if (look.day) 1f else 0f, look.hold, look.limit, look.shine, look.zoom),
    intArrayOf(look.tint, look.rim, look.ground, look.plain),
  )
}

/**
 * A pane of glass, as big as its parent. From Android 13 on it is a lens (Shaders.kt); on Android 12 the page is out of focus under a
 * tint, with a thin bright rim; and where nothing can be seen through it, a plain colour.
 */
@SuppressLint("ViewConstructor")
class FolioGlassView(context: Context, appContext: AppContext) : BehindView(context, appContext) {
  var look = GlassLook()
    set(value) {
      field = value
      fresh = true
    }

  /** The corners, in dp: never more than half the pane, so one that changes size stays a capsule. */
  var radius = 0f
    set(value) {
      field = value
      invalidate()
    }

  /** How far a drop of glass is raised from what it lies on: from 0, when it is not there at all, to 1. */
  var lift = 1f
    set(value) {
      if (field == value) return
      field = value
      invalidate()
    }

  private var fresh = false
  private var shown: Blend? = null
  private var passing: ValueAnimator? = null
  private val node = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) RenderNode("FolioGlassView") else null
  private val lens = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Lens() else null
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

  /** Once all the props of an update are here: the pane passes from the look it had to the new one. */
  fun settle() {
    if (!fresh) return
    fresh = false
    val to = Pane.of(look)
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
          this@FolioGlassView.invalidate()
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
    if (width == 0 || height == 0 || lift <= .002f) return
    val round = min(radius * dp, min(width, height) / 2f)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canvas.isHardwareAccelerated && sees && node != null) through(canvas, node, look, round)
    else plain(canvas, look, round)
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private fun through(canvas: Canvas, node: RenderNode, look: Blend, round: Float) {
    // What the blur and the curve take from beyond the pane.
    val air = ceil((look.numbers[0] * 2f + 2f) * dp).toInt()
    node.setPosition(-air, -air, width + air, height + air)
    val inner = node.beginRecording()
    try {
      inner.drawColor(look.colors[Pane.GROUND])
      inner.translate(air.toFloat(), air.toFloat())
      drawBehind(inner)
    } finally {
      node.endRecording()
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && lens != null) {
      node.setRenderEffect(lens.through(look, lift, width, height, air, round, dp))
      canvas.drawRenderNode(node)
      return
    }
    node.setRenderEffect(softened(look))
    canvas.drawRenderNode(node)
    rim(canvas, look, round)
  }

  /** Android 12, without shaders: out of focus, the colours a little stronger, the light held back and the tint, all of it with one matrix. */
  @RequiresApi(Build.VERSION_CODES.S)
  private fun softened(look: Blend): RenderEffect {
    val numbers = look.numbers
    val tint = look.colors[Pane.TINT]
    val alpha = (tint ushr 24) / 255f
    val day = numbers[Pane.DAY]
    val keep = numbers[Pane.LIMIT] * (1f - alpha)
    val matrix = ColorMatrix().apply { setSaturation(numbers[4]) }
    val lifted = { channel: Int -> 255f * day * (1f - numbers[Pane.LIMIT]) * (1f - alpha) + channel * alpha }
    matrix.postConcat(ColorMatrix(floatArrayOf(
      keep, 0f, 0f, 0f, lifted(tint shr 16 and 255),
      0f, keep, 0f, 0f, lifted(tint shr 8 and 255),
      0f, 0f, keep, 0f, lifted(tint and 255),
      0f, 0f, 0f, 1f, 0f,
    )))
    val filter = ColorMatrixColorFilter(matrix)
    val blur = numbers[0] * dp
    return if (blur <= 0f) RenderEffect.createColorFilterEffect(filter)
    else RenderEffect.createColorFilterEffect(filter, RenderEffect.createBlurEffect(blur, blur, Shader.TileMode.CLAMP))
  }

  private fun rim(canvas: Canvas, look: Blend, round: Float) {
    val color = look.colors[Pane.RIM]
    val strength = look.numbers[Pane.SHINE] * (color ushr 24)
    val at = { part: Float -> ColorUtils.setAlphaComponent(color, (strength * part).toInt().coerceIn(0, 255)) }
    val half = dp / 2f
    paint.reset()
    paint.isAntiAlias = true
    paint.style = Paint.Style.STROKE
    paint.strokeWidth = dp
    paint.shader = LinearGradient(0f, 0f, width * .35f, height.toFloat(), intArrayOf(at(.8f), at(.16f), at(.4f)), floatArrayOf(0f, .55f, 1f), Shader.TileMode.CLAMP)
    canvas.drawRoundRect(half, half, width - half, height - half, round - half, round - half, paint)
  }

  private fun plain(canvas: Canvas, look: Blend, round: Float) {
    paint.reset()
    paint.isAntiAlias = true
    paint.color = look.colors[Pane.PLAIN]
    canvas.drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), round, round, paint)
    rim(canvas, look, round)
  }
}
