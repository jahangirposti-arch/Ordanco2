package fm.folio.glass

import android.graphics.RenderEffect
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import androidx.annotation.RequiresApi

/** The shaders, apart: before Android 13 there is no such class, and this one is then never loaded. */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal class Lens {
  private val shader = RuntimeShader(LENS)

  /** What is seen through a pane `width` by `height`, in pixels, with `air` round it. */
  fun through(look: Blend, lift: Float, width: Int, height: Int, air: Int, radius: Float, dp: Float): RenderEffect {
    val (blur, depth, bend, fringe, vivid) = look.numbers
    val zoom = 1f + (look.numbers[Pane.ZOOM] - 1f) * lift
    shader.setFloatUniform("size", width.toFloat(), height.toFloat())
    shader.setFloatUniform("air", air.toFloat())
    shader.setFloatUniform("radius", radius)
    shader.setFloatUniform("unit", dp)
    shader.setFloatUniform("depth", depth * dp)
    shader.setFloatUniform("bend", bend * dp * lift)
    shader.setFloatUniform("fringe", fringe * lift)
    shader.setFloatUniform("vivid", vivid)
    shader.setFloatUniform("day", look.numbers[Pane.DAY])
    shader.setFloatUniform("hold", look.numbers[Pane.HOLD])
    shader.setFloatUniform("limit", look.numbers[Pane.LIMIT])
    shader.setFloatUniform("shine", look.numbers[Pane.SHINE] * lift)
    shader.setFloatUniform("zoom", zoom)
    shader.setColorUniform("tint", look.colors[Pane.TINT])
    shader.setColorUniform("rim", look.colors[Pane.RIM])
    val seen = RenderEffect.createRuntimeShaderEffect(shader, "page")
    return if (blur <= 0f) seen else RenderEffect.createChainEffect(seen, RenderEffect.createBlurEffect(blur * dp, blur * dp, Shader.TileMode.CLAMP))
  }
}

// In pixels of the small drawing: about what there is between two looks of the shader.
private const val SOFT = 3f

/** The two goes of the mist, one after the other. */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal class Mist {
  private val across = RuntimeShader(MIST)
  private val down = RuntimeShader(MIST)

  fun over(look: Blend, foot: Boolean, width: Int, height: Int, dp: Float): RenderEffect {
    for (shader in arrayOf(across, down)) {
      shader.setFloatUniform("size", width.toFloat(), height.toFloat())
      shader.setFloatUniform("way", if (shader === across) 1f else 0f, if (shader === across) 0f else 1f)
      shader.setFloatUniform("blur", look.numbers[0] * dp)
      shader.setFloatUniform("foot", if (foot) 1f else 0f)
      shader.setFloatUniform("last", if (shader === across) 1f else 0f)
      shader.setFloatUniform("day", look.numbers[1])
      shader.setFloatUniform("hold", look.numbers[2])
      shader.setFloatUniform("limit", look.numbers[3])
      shader.setColorUniform("tint", look.colors[0])
    }
    // Down first: across, everything in a row is as out of focus as the rest of it, and no light is left standing in a line. And before
    // both, a little out of focus all over: the shader looks every few points, and would leave a weave of what is finer than that.
    val soft = RenderEffect.createBlurEffect(SOFT, SOFT, Shader.TileMode.CLAMP)
    return RenderEffect.createChainEffect(RenderEffect.createRuntimeShaderEffect(across, "page"), RenderEffect.createChainEffect(RenderEffect.createRuntimeShaderEffect(down, "page"), soft))
  }
}
