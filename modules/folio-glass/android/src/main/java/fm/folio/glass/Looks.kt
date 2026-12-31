package fm.folio.glass

import android.animation.ArgbEvaluator
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.OptimizedRecord

/** How a pane of glass looks: measures in dp, colours as Android counts them. The app has one for each thing glass is for (tokens.js). */
@OptimizedRecord
class GlassLook : Record {
  /** How out of focus the page is behind it. */
  @Field val blur: Float = 0f
  /** How far in from its rim the pane is curved, and how far the page bends there. */
  @Field val depth: Float = 0f
  @Field val bend: Float = 0f
  /** How far apart the curve leaves the colours, from 0 to 1. */
  @Field val fringe: Float = 0f
  /** How strong the colours behind are: 1 as they are. */
  @Field val vivid: Float = 1f
  /** By day the glass is light and takes dark words; by night the other way round. */
  @Field val day: Boolean = false
  /** From where the light behind (by day the shadow) is held back, and where it never gets to, so what is written on it can be read. */
  @Field val hold: Float = 1f
  @Field val limit: Float = 1f
  /** The rim, from 0 to 1. */
  @Field val shine: Float = 0f
  /** How much larger things are seen through it. */
  @Field val zoom: Float = 1f
  @Field val tint: Int = 0
  @Field val rim: Int = 0
  /** What there is behind the page itself, and what the pane is where nothing can be seen through it. */
  @Field val ground: Int = 0
  @Field val plain: Int = 0
  /** How long it takes to pass from one look to the next one, in milliseconds. */
  @Field val glide: Int = 0
}

/** How the edge of the screen looks where the page goes under the clock, or under the bar at its foot. */
@OptimizedRecord
class MistLook : Record {
  @Field val foot: Boolean = false
  @Field val blur: Float = 0f
  @Field val day: Boolean = false
  @Field val hold: Float = 1f
  @Field val limit: Float = 1f
  @Field val tint: Int = 0
  @Field val ground: Int = 0
  @Field val glide: Int = 0
}

/** The numbers and the colours of a look, which can be halfway between two. */
internal class Blend(val numbers: FloatArray, val colors: IntArray) {
  fun towards(other: Blend, at: Float) = Blend(
    FloatArray(numbers.size) { numbers[it] + (other.numbers[it] - numbers[it]) * at },
    IntArray(colors.size) { evaluator.evaluate(at, colors[it], other.colors[it]) as Int },
  )

  fun same(other: Blend) = numbers.contentEquals(other.numbers) && colors.contentEquals(other.colors)

  private companion object {
    val evaluator = ArgbEvaluator()
  }
}
