import ExpoModulesCore
import UIKit

/**
 * Tells the system tab bar which scroll view is on screen, with UIKit's own `setContentScrollView(_:for:)`.
 *
 * On iOS 26 `UITabBarController` minimizes its bar, and moves the accessory into it, as that scroll view moves. By
 * itself it only looks for one as the first view inside the tab, and a tab here keeps its first page mounted below the
 * pages pushed over it, so it would follow the wrong list or none. Nothing is drawn, replaced or styled.
 */
public final class FolioTabScrollModule: Module {
  @MainActor private var requested = 0

  public func definition() -> ModuleDefinition {
    Name("FolioTabScroll")

    AsyncFunction("follow") { (viewTag: Int) in
      Task { @MainActor [weak self] in
        await self?.follow(viewTag)
      }
    }
  }

  /// The page may still be on its way into the window: it is looked for during its first second, unless another one follows.
  @MainActor
  private func follow(_ viewTag: Int) async {
    requested = viewTag
    for _ in 0..<20 {
      if requested != viewTag || attach(viewTag) { return }
      try? await Task.sleep(nanoseconds: 50_000_000)
    }
  }

  @MainActor
  private func attach(_ viewTag: Int) -> Bool {
    guard let view = appContext?.findView(withTag: viewTag, ofType: UIView.self), view.window != nil,
      let scrollView = view as? UIScrollView ?? view.subviews.lazy.compactMap({ $0 as? UIScrollView }).first,
      let screen = tabScreen(of: view)
    else { return false }
    if screen.contentScrollView(for: .bottom) !== scrollView {
      screen.setContentScrollView(scrollView, for: .bottom)
    }
    return true
  }

  /// The view controller that the tab bar controller shows for the tab that holds `view`.
  @MainActor
  private func tabScreen(of view: UIView) -> UIViewController? {
    var responder: UIResponder? = view
    while let current = responder {
      if let controller = current as? UIViewController, controller.parent is UITabBarController { return controller }
      responder = current.next
    }
    return nil
  }
}
