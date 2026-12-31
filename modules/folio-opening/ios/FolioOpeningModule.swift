import ExpoModulesCore
import UIKit

/// The colours of the screen with the logo: `paper` behind it and `mark` for the logo, with the phone in light and in dark.
private let storedKey = "folio.opening"

/// Keeps the colours of the theme that was chosen (src/app/opening.js), for the next time the app opens, and holds a picture of the
/// screen over the app while it changes from one theme to another (src/app/themeFade.js).
public final class FolioOpeningModule: Module {
  private var picture: UIView?

  public func definition() -> ModuleDefinition {
    Name("FolioOpening")

    Function("remember") { (colours: [String: [String: String]]) in
      UserDefaults.standard.set(colours, forKey: storedKey)
    }

    AsyncFunction("hold") { () -> Bool in
      guard let window = self.appContext?.utilities?.currentViewController()?.view.window,
        let shot = window.snapshotView(afterScreenUpdates: false)
      else { return false }
      shot.isUserInteractionEnabled = false
      shot.accessibilityElementsHidden = true
      window.addSubview(shot)
      self.picture?.removeFromSuperview()
      self.picture = shot
      // One that is forgotten never stays over the app.
      DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [weak shot] in shot?.removeFromSuperview() }
      return true
    }.runOnQueue(.main)

    AsyncFunction("release") { (duration: Double) in
      guard let shot = self.picture else { return }
      self.picture = nil
      UIView.animate(withDuration: duration / 1000, delay: 0, options: [.curveEaseInOut, .allowUserInteraction]) {
        shot.alpha = 0
      } completion: { _ in
        shot.removeFromSuperview()
      }
    }.runOnQueue(.main)
  }
}

/**
 * Puts those colours on the screen with the logo, from the first moment the app draws anything of its own.
 *
 * What iOS shows before that, while it is still starting the app, is a picture that it keeps and that no app can change: it only
 * follows the light or dark of the phone (app.json, expo-splash-screen). expo-splash-screen then puts the same screen, now a
 * view, over the app until its first page is ready. That view is the one that is coloured here: nothing is added, so that there
 * is nothing more to take away. Without it, or without colours yet, everything stays as it was.
 */
public final class FolioOpeningAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func customizeRootView(_ rootView: UIView) {
    guard let colours = UserDefaults.standard.dictionary(forKey: storedKey) as? [String: [String: String]] else { return }
    if !paint(rootView, with: colours) {
      // The view of the logo may be put in place by a subscriber that comes after this one.
      DispatchQueue.main.async { [weak self, weak rootView] in
        guard let self, let rootView else { return }
        _ = self.paint(rootView, with: colours)
      }
    }
  }

  private func paint(_ rootView: UIView, with colours: [String: [String: String]]) -> Bool {
    guard rootView.responds(to: NSSelectorFromString("loadingView")),
      let screen = rootView.value(forKey: "loadingView") as? UIView,
      let paper = colour("paper", of: colours), let mark = colour("mark", of: colours)
    else { return false }
    screen.backgroundColor = paper
    for logo in pictures(in: screen) {
      logo.image = logo.image?.withRenderingMode(.alwaysTemplate)
      logo.tintColor = mark
    }
    return true
  }

  private func pictures(in view: UIView) -> [UIImageView] {
    var found: [UIImageView] = []
    for child in view.subviews {
      if let picture = child as? UIImageView {
        found.append(picture)
      } else {
        found.append(contentsOf: pictures(in: child))
      }
    }
    return found
  }

  /// One of the two colours, which changes with the light or dark of the phone when the theme follows it.
  private func colour(_ name: String, of colours: [String: [String: String]]) -> UIColor? {
    guard let light = FolioOpeningAppDelegateSubscriber.read(colours["light"]?[name]),
      let dark = FolioOpeningAppDelegateSubscriber.read(colours["dark"]?[name])
    else { return nil }
    return UIColor { traits in
      traits.userInterfaceStyle == .dark ? dark : light
    }
  }

  /// `#RRGGBB`.
  private static func read(_ text: String?) -> UIColor? {
    guard let text, text.count == 7, text.hasPrefix("#"), let value = UInt32(text.dropFirst(), radix: 16) else { return nil }
    return UIColor(
      red: CGFloat((value >> 16) & 0xFF) / 255, green: CGFloat((value >> 8) & 0xFF) / 255, blue: CGFloat(value & 0xFF) / 255, alpha: 1
    )
  }
}
