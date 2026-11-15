import ActivityKit
import ExpoModulesCore
import Foundation

// MUST stay identical to the copy in targets/rest-pill/RestPill.swift: ActivityKit matches the
// app's activity to the widget's view by this type's name and its Codable shape.
@available(iOS 16.1, *)
struct RestActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var endsAt: Double  // seconds since 1970
    var total: Double  // seconds this rest was set to
    var nextSet: Int
  }

  var liftName: String
  var accent: String  // "#rrggbb"
}

// Called from modules/rest-activity/index.ts. Every function is fail-soft: on iOS below 16.2, with
// Live Activities switched off, or on any ActivityKit error it does nothing, and the in-app pill and
// the "Rest is up" notification still work.
public class RestActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RestActivity")

    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    // Start the pill, or update the one already showing (a new set, or -15 / +15).
    // staleDate = the moment the rest ends: iOS then redraws the pill with isStale = true (red).
    Function("start") { (liftName: String, accent: String, endsAt: Double, total: Double, nextSet: Int) -> Void in
      guard #available(iOS 16.2, *) else { return }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
      let state = RestActivityAttributes.ContentState(endsAt: endsAt, total: total, nextSet: nextSet)
      let content = ActivityContent(state: state, staleDate: Date(timeIntervalSince1970: endsAt))
      Task {
        let running = Activity<RestActivityAttributes>.activities
        if let first = running.first, first.attributes.liftName == liftName,
          first.attributes.accent == accent
        {
          await first.update(content)
          for extra in running.dropFirst() {
            await extra.end(nil, dismissalPolicy: .immediate)
          }
          return
        }
        for old in running {
          await old.end(nil, dismissalPolicy: .immediate)
        }
        do {
          _ = try Activity.request(
            attributes: RestActivityAttributes(liftName: liftName, accent: accent),
            content: content,
            pushType: nil
          )
        } catch {
          // Too many activities, switched off mid-flight, etc.: the in-app pill carries on.
        }
      }
    }

    Function("end") { () -> Void in
      guard #available(iOS 16.2, *) else { return }
      Task {
        for activity in Activity<RestActivityAttributes>.activities {
          await activity.end(nil, dismissalPolicy: .immediate)
        }
      }
    }
  }
}
