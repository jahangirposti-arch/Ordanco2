import AVFoundation
import AVKit
import ExpoModulesCore
import MediaPlayer
import UIKit

public final class FolioAudioRouteModule: Module {
  private var routeObserver: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("FolioAudioRoute")

    Events("onRouteChange")

    Constant("supportsOutputPicker") { true }

    Constant("supportsSystemVolume") { true }

    Function("getRoute") { () -> [String: Any] in
      return FolioAudioRouteModule.currentRoute()
    }

    Function("getVolume") { () -> Double in
      return Double(AVAudioSession.sharedInstance().outputVolume)
    }

    OnStartObserving("onRouteChange") {
      self.watchRoute()
    }

    OnStopObserving("onRouteChange") {
      self.stopWatchingRoute()
    }

    OnDestroy {
      self.stopWatchingRoute()
    }

    View(FolioAudioRouteView.self) {
      Prop("iconTint") { (view, color: UIColor?) in
        view.picker.tintColor = color ?? .label
      }

      Prop("activeIconTint") { (view, color: UIColor?) in
        view.picker.activeTintColor = color ?? .systemBlue
      }
    }

    View(FolioVolumeView.self) {
      Events("onVolume")

      AsyncFunction("setVolume") { (view: FolioVolumeView, volume: Double) -> Double? in
        return view.setVolume(volume)
      }
    }
  }

  private func watchRoute() {
    guard routeObserver == nil else { return }
    routeObserver = NotificationCenter.default.addObserver(
      forName: AVAudioSession.routeChangeNotification, object: nil, queue: nil
    ) { [weak self] _ in
      self?.sendEvent("onRouteChange", FolioAudioRouteModule.currentRoute())
    }
  }

  private func stopWatchingRoute() {
    guard let observer = routeObserver else { return }
    NotificationCenter.default.removeObserver(observer)
    routeObserver = nil
  }

  /// What the music sounds through: its kind of port, in the words that audioRoute.js knows, and its own name. Both are
  /// empty when there is no output.
  private static func currentRoute() -> [String: Any] {
    guard let port = AVAudioSession.sharedInstance().currentRoute.outputs.first else {
      return ["type": "", "name": ""]
    }
    return ["type": kind(of: port.portType), "name": port.portName]
  }

  private static func kind(of port: AVAudioSession.Port) -> String {
    switch port {
    case .builtInSpeaker: return "Speaker"
    case .builtInReceiver: return "Receiver"
    case .headphones: return "Headphones"
    case .bluetoothA2DP: return "BluetoothA2DPOutput"
    case .bluetoothLE: return "BluetoothLE"
    case .bluetoothHFP: return "BluetoothHFP"
    case .carAudio: return "CarAudio"
    case .airPlay: return "AirPlay"
    case .HDMI: return "HDMIOutput"
    case .lineOut: return "LineOut"
    case .usbAudio: return "USBAudio"
    default: return port.rawValue
    }
  }
}

final class FolioAudioRouteView: ExpoView {
  let picker = AVRoutePickerView(frame: .zero)

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    picker.prioritizesVideoDevices = false
    picker.translatesAutoresizingMaskIntoConstraints = false
    addSubview(picker)

    NSLayoutConstraint.activate([
      picker.topAnchor.constraint(equalTo: topAnchor),
      picker.bottomAnchor.constraint(equalTo: bottomAnchor),
      picker.leadingAnchor.constraint(equalTo: leadingAnchor),
      picker.trailingAnchor.constraint(equalTo: trailingAnchor),
    ])
  }
}

/**
 * The iPhone's own volume, for the bar that the app draws (VolumeSlider.js).
 *
 * iOS lets an app move it only through the slider of an `MPVolumeView`, and shows no notice of its own when a button of
 * the phone is pressed while there is one in the window. This one is there, out of sight, for as long as the app's bar is.
 */
final class FolioVolumeView: ExpoView {
  let onVolume = EventDispatcher()

  private let system = MPVolumeView(frame: CGRect(x: -2_000, y: -2_000, width: 160, height: 40))
  private var observation: NSKeyValueObservation?
  private var told: Float?

  private var slider: UISlider? {
    return system.subviews.compactMap { $0 as? UISlider }.first
  }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    accessibilityElementsHidden = true
    addSubview(system)
    // The slider hears of the buttons also in pause, when the audio session is not active and tells nothing.
    slider?.addTarget(self, action: #selector(sliderMoved(_:)), for: .valueChanged)
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    observation?.invalidate()
    observation = nil
    told = nil
    guard window != nil else { return }
    observation = AVAudioSession.sharedInstance().observe(\.outputVolume, options: [.initial, .new]) { [weak self] session, _ in
      let volume = session.outputVolume
      DispatchQueue.main.async {
        self?.tell(volume)
      }
    }
  }

  /// Gives where the volume ends, or nil if the system no longer offers its slider: the bar then goes back to where it is.
  func setVolume(_ volume: Double) -> Double? {
    guard let slider = slider else { return nil }
    slider.setValue(Float(min(1, max(0, volume))), animated: false)
    slider.sendActions(for: .valueChanged)
    slider.sendActions(for: .touchUpInside)
    return Double(slider.value)
  }

  @objc private func sliderMoved(_ slider: UISlider) {
    tell(slider.value)
  }

  private func tell(_ volume: Float) {
    guard window != nil, told != volume else { return }
    told = volume
    onVolume(["volume": Double(volume)])
  }
}
