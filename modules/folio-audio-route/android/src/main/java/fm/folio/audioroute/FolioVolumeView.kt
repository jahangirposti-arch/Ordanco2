package fm.folio.audioroute

import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Build
import android.view.KeyEvent
import android.view.View
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.roundToInt

// The system's own broadcast. Android gives no public name to it, and the ones of Google (Media3) write it out too.
private const val volumeChanged = "android.media.VOLUME_CHANGED_ACTION"

/** The volume of the music, from 0 to 1. */
internal val AudioManager.musicVolume: Double
  get() = getStreamVolume(AudioManager.STREAM_MUSIC).toDouble() / getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)

/**
 * The phone's own volume, for the bar that the app draws (VolumeSlider.js). While it is in a window, the volume buttons
 * pressed there move the music without the system's panel, and the bar hears of every change.
 */
@SuppressLint("ViewConstructor")
class FolioVolumeView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onVolume by EventDispatcher()
  private val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

  private val changes = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) = tell()
  }

  // The buttons reach the window of the player, a dialog, and not the activity: a view of it is what can hear them.
  // Before Android 9 there is no such thing, and the system shows its panel as always.
  private val buttons by lazy { View.OnUnhandledKeyEventListener { _, event -> press(event) } }

  @SuppressLint("UnspecifiedRegisterReceiverFlag")
  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    context.registerReceiver(changes, IntentFilter(volumeChanged))
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      addOnUnhandledKeyEventListener(buttons)
    }
    tell()
  }

  override fun onDetachedFromWindow() {
    context.unregisterReceiver(changes)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      removeOnUnhandledKeyEventListener(buttons)
    }
    super.onDetachedFromWindow()
  }

  /** Gives where the volume ends, as it goes by steps, or null if the system does not let it move. */
  fun setVolume(volume: Double): Double? {
    val step = (volume.coerceIn(0.0, 1.0) * audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)).roundToInt()
    return try {
      audio.setStreamVolume(AudioManager.STREAM_MUSIC, step, 0)
      audio.musicVolume
    } catch (error: SecurityException) {
      null
    }
  }

  private fun press(event: KeyEvent): Boolean {
    val direction = when (event.keyCode) {
      KeyEvent.KEYCODE_VOLUME_UP -> AudioManager.ADJUST_RAISE
      KeyEvent.KEYCODE_VOLUME_DOWN -> AudioManager.ADJUST_LOWER
      else -> return false
    }
    if (event.action != KeyEvent.ACTION_DOWN) return true
    val before = audio.musicVolume
    audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, 0)
    // With headphones Android asks before it goes past a safe level, and only its own panel can ask.
    if (direction == AudioManager.ADJUST_RAISE && before < 1 && audio.musicVolume == before) {
      audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, AudioManager.FLAG_SHOW_UI)
    }
    return true
  }

  private fun tell() {
    onVolume(mapOf("volume" to audio.musicVolume))
  }
}
