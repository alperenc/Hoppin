import ExpoModulesCore
import UIKit

public final class HoppinHingeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HoppinHinge")
    AsyncFunction("celebrate") {
      UINotificationFeedbackGenerator().notificationOccurred(.success)
    }.runOnQueue(.main)
    View(HoppinHingeView.self) {
      Events("onHingeChange")
      OnViewDidUpdateProps { (view: HoppinHingeView) in view.publish() }
    }
  }
}

final class HoppinHingeView: ExpoView {
  let onHingeChange = EventDispatcher()
  private var available = false
  private var degrees = 180.0
  private var status = "unknown"
  private var lastPayload: NSDictionary?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    isAccessibilityElement = false
    if #available(iOS 27.1, *) {
      let interaction = UIHingeInteraction { [weak self] _, update in
        guard let self else { return }
        if let hinge = update.hinge {
          self.available = true
          self.degrees = Double(hinge.angle) * 180 / .pi
          switch hinge.status {
          case .closed: self.status = "closed"
          case .partiallyOpen: self.status = "partial"
          case .fullyOpen: self.status = "open"
          default: self.status = "unknown"
          }
        } else {
          self.available = false
          self.status = "unknown"
        }
        self.publish()
      }
      addInteraction(interaction)
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    publish()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    lastPayload = nil
    publish()
  }

  func publish() {
    guard window != nil, bounds.width > 0, bounds.height > 0 else { return }
    var payload: [String: Any] = [
      "available": available, "degrees": degrees, "status": status,
      "divisionAxis": "none", "divisionStart": 0.5, "divisionEnd": 0.5
    ]
    // Layout uses the actual reserved division, never the hinge angle or device name.
    if #available(iOS 27.1, *),
       let division = reservedRegions(kind: .division, options: [.includeInactive]).first {
      let frame = division.frame
      let horizontal = frame.width > frame.height
      let dimension = horizontal ? bounds.height : bounds.width
      let start = horizontal ? frame.minY : frame.minX
      let end = horizontal ? frame.maxY : frame.maxX
      payload["divisionAxis"] = horizontal ? "horizontal" : "vertical"
      payload["divisionStart"] = Double(min(1, max(0, start / dimension)))
      payload["divisionEnd"] = Double(min(1, max(0, end / dimension)))
    }
    let next = payload as NSDictionary
    guard lastPayload != next else { return }
    lastPayload = next
    onHingeChange(payload)
  }
}
