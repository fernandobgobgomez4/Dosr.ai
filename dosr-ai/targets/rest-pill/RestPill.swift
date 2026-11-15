import ActivityKit
import SwiftUI
import WidgetKit

// The rest timer's lock-screen + Dynamic Island pill: the same pill as the app's
// (components/lifts/RestPill.tsx) — ring, big clock, "Bench · set 3 next". iOS counts it down by
// itself (Text/ProgressView timerInterval), no app or network needed. When the rest ends, iOS marks
// the activity stale (staleDate = end, set by modules/rest-activity) and this redraws it red.

// MUST stay identical to the copy in modules/rest-activity/ios/RestActivityModule.swift.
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

// lib/theme.ts tokens: card #15151a, mutedHi #71717a, red #ef4444.
private let pillCard = Color(red: 21 / 255, green: 21 / 255, blue: 26 / 255)
private let pillMuted = Color(red: 113 / 255, green: 113 / 255, blue: 122 / 255)
private let pillRed = Color(red: 239 / 255, green: 68 / 255, blue: 68 / 255)

private func pillColor(_ hex: String) -> Color {
  let clean = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
  guard clean.count == 6, let value = UInt64(clean, radix: 16) else {
    return Color(red: 16 / 255, green: 185 / 255, blue: 129 / 255)  // emerald
  }
  return Color(
    red: Double((value >> 16) & 0xFF) / 255,
    green: Double((value >> 8) & 0xFF) / 255,
    blue: Double(value & 0xFF) / 255
  )
}

// The widget target's minimum iOS is 16.2 (expo-target.config.js), so nothing below needs an
// availability check.

// Everything the views need, worked out once from the activity.
struct RestPillModel {
  let liftName: String
  let nextSet: Int
  let range: ClosedRange<Date>
  let over: Bool
  let tint: Color

  init(_ context: ActivityViewContext<RestActivityAttributes>) {
    let end = Date(timeIntervalSince1970: context.state.endsAt)
    let start = end.addingTimeInterval(-max(1, context.state.total))
    liftName = context.attributes.liftName
    nextSet = context.state.nextSet
    range = start...end
    over = context.isStale
    tint = context.isStale ? pillRed : pillColor(context.attributes.accent)
  }
}

struct RestRing: View {
  let model: RestPillModel
  let size: CGFloat

  var body: some View {
    Group {
      if model.over {
        Circle()
          .stroke(model.tint, lineWidth: size > 24 ? 3.5 : 2.5)
          .padding(size > 24 ? 2 : 1)
      } else {
        ProgressView(
          timerInterval: model.range,
          countsDown: true,
          label: { EmptyView() },
          currentValueLabel: { EmptyView() }
        )
        .progressViewStyle(.circular)
        .tint(model.tint)
      }
    }
    .frame(width: size, height: size)
  }
}

struct RestClock: View {
  let model: RestPillModel
  let size: CGFloat

  var body: some View {
    Group {
      if model.over {
        Text("Rest is up")
      } else {
        Text(timerInterval: model.range, countsDown: true)
      }
    }
    .font(.system(size: size, weight: .heavy, design: .monospaced))
    .monospacedDigit()
    .foregroundColor(model.over ? pillRed : .white)
    .lineLimit(1)
  }
}

struct RestSubtitle: View {
  let model: RestPillModel

  var body: some View {
    Text(model.over ? "Go · \(model.liftName) set \(model.nextSet)" : "\(model.liftName) · set \(model.nextSet) next")
      .font(.system(size: 13, weight: model.over ? .bold : .regular))
      .foregroundColor(model.over ? pillRed : pillMuted)
      .lineLimit(1)
  }
}

struct RestLockScreenView: View {
  let model: RestPillModel

  var body: some View {
    HStack(spacing: 14) {
      RestRing(model: model, size: 40)
      VStack(alignment: .leading, spacing: 2) {
        RestClock(model: model, size: 26)
        RestSubtitle(model: model)
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 18)
    .padding(.vertical, 14)
  }
}

struct RestPillWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: RestActivityAttributes.self) { context in
      RestLockScreenView(model: RestPillModel(context))
        .activityBackgroundTint(pillCard)
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          RestRing(model: RestPillModel(context), size: 40)
            .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.center) {
          VStack(alignment: .leading, spacing: 2) {
            RestClock(model: RestPillModel(context), size: 24)
            RestSubtitle(model: RestPillModel(context))
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      } compactLeading: {
        RestRing(model: RestPillModel(context), size: 18)
      } compactTrailing: {
        RestClock(model: RestPillModel(context), size: 14)
          .frame(maxWidth: 52)
      } minimal: {
        RestRing(model: RestPillModel(context), size: 18)
      }
      .keylineTint(RestPillModel(context).tint)
    }
  }
}

@main
struct RestPillBundle: WidgetBundle {
  var body: some Widget {
    RestPillWidget()
  }
}
