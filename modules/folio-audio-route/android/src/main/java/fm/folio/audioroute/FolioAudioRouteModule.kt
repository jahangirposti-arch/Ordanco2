package fm.folio.audioroute

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.media.MediaRouter2
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FolioAudioRouteModule : Module() {
  private val audio: AudioManager by lazy {
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  }
  private val handler = Handler(Looper.getMainLooper())
  private var watching = false
  private var told: Map<String, String>? = null

  override fun definition() = ModuleDefinition {
    Name("FolioAudioRoute")

    Events("onRouteChange")

    Constant("supportsOutputPicker") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
    }

    // Some tablets and televisions have a volume that no app can move.
    Constant("supportsSystemVolume") {
      !audio.isVolumeFixed
    }

    Function("getRoute") {
      currentRoute()
    }

    Function("getVolume") {
      audio.musicVolume
    }

    AsyncFunction("showOutputPicker") {
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && activity != null) {
        MediaRouter2.getInstance(activity).showSystemOutputSwitcher()
      } else {
        false
      }
    }.runOnQueue(Queues.MAIN)

    OnStartObserving("onRouteChange") {
      watchRoute()
    }

    OnStopObserving("onRouteChange") {
      stopWatchingRoute()
    }

    OnDestroy {
      stopWatchingRoute()
    }

    View(FolioVolumeView::class) {
      Events("onVolume")

      AsyncFunction("setVolume") { view: FolioVolumeView, volume: Double ->
        view.setVolume(volume)
      }.runOnQueue(Queues.MAIN)
    }
  }

  private val devices = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) = lookSoon()
    override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) = lookSoon()
  }

  // Choosing another output among the ones already connected adds and removes none: what tells of it is the song that moves.
  private val playbacks by lazy {
    object : AudioManager.AudioPlaybackCallback() {
      override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>?) = lookSoon()
    }
  }

  private val look = Runnable {
    val route = currentRoute()
    if (watching && route != told) {
      told = route
      sendEvent("onRouteChange", route)
    }
  }

  /** At once, and again when the system has settled: it tells of a device a little before the sound goes to it. */
  private fun lookSoon() {
    handler.removeCallbacks(look)
    handler.post(look)
    handler.postDelayed(look, 700)
  }

  private fun watchRoute() {
    if (watching) return
    watching = true
    told = currentRoute()
    audio.registerAudioDeviceCallback(devices, handler)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      audio.registerAudioPlaybackCallback(playbacks, handler)
    }
  }

  private fun stopWatchingRoute() {
    if (!watching) return
    watching = false
    handler.removeCallbacks(look)
    audio.unregisterAudioDeviceCallback(devices)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      audio.unregisterAudioPlaybackCallback(playbacks)
    }
  }

  /** What the music sounds through: its kind, in the words that audioRoute.js knows (iOS's own), and its name. */
  private fun currentRoute(): Map<String, String> {
    val output = currentOutput()
    return mapOf(
      "type" to (output?.let { kindOf(it.type) } ?: ""),
      "name" to (output?.productName?.toString() ?: "")
    )
  }

  private fun currentOutput(): AudioDeviceInfo? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val music = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build()
      audio.getAudioDevicesForAttributes(music).firstOrNull()?.let { return it }
    }
    // Before Android 13 it is only known what is connected: the music goes to the first of these.
    val connected = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
    return connected.minByOrNull { device ->
      preferred.indexOf(kindOf(device.type)).let { if (it < 0) preferred.size else it }
    }
  }

  private val preferred = listOf("BluetoothA2DPOutput", "BluetoothLE", "Headphones", "USBAudio", "HDMIOutput", "CarAudio", "LineOut", "Speaker")

  private fun kindOf(type: Int): String = when (type) {
    AudioDeviceInfo.TYPE_BUILTIN_SPEAKER, AudioDeviceInfo.TYPE_BUILTIN_SPEAKER_SAFE -> "Speaker"
    AudioDeviceInfo.TYPE_BUILTIN_EARPIECE -> "Receiver"
    AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_HEADSET -> "Headphones"
    AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_HEARING_AID -> "BluetoothA2DPOutput"
    AudioDeviceInfo.TYPE_BLE_HEADSET -> "BluetoothLE"
    AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> "BluetoothHFP"
    AudioDeviceInfo.TYPE_BLE_SPEAKER, AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_LINE_DIGITAL,
    AudioDeviceInfo.TYPE_AUX_LINE, AudioDeviceInfo.TYPE_DOCK -> "LineOut"
    AudioDeviceInfo.TYPE_HDMI, AudioDeviceInfo.TYPE_HDMI_ARC, AudioDeviceInfo.TYPE_HDMI_EARC -> "HDMIOutput"
    AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_ACCESSORY -> "USBAudio"
    AudioDeviceInfo.TYPE_BUS -> "CarAudio"
    else -> ""
  }
}
