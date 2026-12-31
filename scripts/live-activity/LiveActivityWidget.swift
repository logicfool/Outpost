import ActivityKit
import SwiftUI
import WidgetKit

struct LiveActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var subtitle: String?
    var timerEndDateInMilliseconds: Double?
    var timerStartDateInMilliseconds: Double?
    var progress: Double?
    var imageName: String?
    var dynamicIslandImageName: String?
  }

  var name: String
  var backgroundColor: String?
  var titleColor: String?
  var subtitleColor: String?
  var progressViewTint: String?
  var progressViewLabelColor: String?
  var deepLinkUrl: String?
  var timerType: DynamicIslandTimerType?
  var padding: Int?
  var paddingDetails: PaddingDetails?
  var imagePosition: String?
  var imageWidth: Int?
  var imageHeight: Int?
  var imageWidthPercent: Double?
  var imageHeightPercent: Double?
  var imageAlign: String?
  var contentFit: String?

  enum DynamicIslandTimerType: String, Codable {
    case circular
    case digital
  }

  struct PaddingDetails: Codable, Hashable {
    var top: Int?
    var bottom: Int?
    var left: Int?
    var right: Int?
    var vertical: Int?
    var horizontal: Int?
  }
}

private func scoreParts(_ title: String) -> (ally: String, enemy: String)? {
  let pieces = title.components(separatedBy: "—").map { $0.trimmingCharacters(in: .whitespaces) }
  guard pieces.count == 2, !pieces[0].isEmpty, !pieces[1].isEmpty else { return nil }
  return (pieces[0], pieces[1])
}

private func timerDate(_ state: LiveActivityAttributes.ContentState) -> Date? {
  if let end = state.timerEndDateInMilliseconds {
    return Date(timeIntervalSince1970: end / 1000)
  }
  if let start = state.timerStartDateInMilliseconds {
    return Date(timeIntervalSince1970: start / 1000)
  }
  return nil
}


private func islandImageOrLabel(imageName: String?, maxWidth: CGFloat, maxHeight: CGFloat) -> some View {
  ZStack {
    Text("LIVE")
      .font(.system(size: maxWidth < 25 ? 7 : 9, weight: .black, design: .rounded))
      .foregroundStyle(.white.opacity(0.72))
      .minimumScaleFactor(0.7)
    if let imageName {
      resizableImage(imageName: imageName)
        .frame(maxWidth: maxWidth, maxHeight: maxHeight)
    }
  }
  .frame(maxWidth: maxWidth, maxHeight: maxHeight)
}

struct LiveActivityWidget: Widget {
  private let accent = Color(hex: "FF4655")

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: LiveActivityAttributes.self) { context in
      LiveActivityView(contentState: context.state, attributes: context.attributes)
        .activityBackgroundTint(
          context.attributes.backgroundColor.map { Color(hex: $0) }
        )
        .activitySystemActionForegroundColor(Color.black)
        .applyWidgetURL(from: context.attributes.deepLinkUrl)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          if let score = scoreParts(context.state.title) {
            VStack(alignment: .leading, spacing: 2) {
              Text("YOU")
                .font(.caption2)
                .fontWeight(.bold)
                .foregroundStyle(.white.opacity(0.6))
              Text(score.ally)
                .font(.system(size: 34, weight: .bold, design: .rounded))
                .foregroundStyle(Color(hex: context.attributes.progressViewTint ?? "FF4655"))
            }
            .padding(.leading, 8)
          } else {
            Text(context.state.title)
              .font(.headline)
              .foregroundStyle(.white)
              .padding(.leading, 8)
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let score = scoreParts(context.state.title) {
            VStack(alignment: .trailing, spacing: 2) {
              Text("ENEMY")
                .font(.caption2)
                .fontWeight(.bold)
                .foregroundStyle(.white.opacity(0.6))
              Text(score.enemy)
                .font(.system(size: 34, weight: .bold, design: .rounded))
                .foregroundStyle(.red)
            }
            .padding(.trailing, 8)
          } else {
            islandImageOrLabel(
              imageName: context.state.dynamicIslandImageName,
              maxWidth: 34,
              maxHeight: 34
            )
            .padding(.trailing, 10)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 4) {
            if let subtitle = context.state.subtitle {
              Text(subtitle)
                .font(.caption)
                .foregroundStyle(.white.opacity(0.7))
            }
            if let progress = context.state.progress {
              ProgressView(value: min(max(progress, 0), 1))
                .tint(Color(hex: context.attributes.progressViewTint ?? "FF4655"))
                .padding(.horizontal, 24)
            }
            if let date = timerDate(context.state) {
              HStack(spacing: 4) {
                Image(systemName: "timer")
                  .font(.caption2)
                Text(date, style: .timer)
                  .font(.caption)
                  .fontWeight(.semibold)
                  .monospacedDigit()
              }
              .foregroundStyle(.white.opacity(0.78))
            }
          }
          .padding(.horizontal, 8)
        }
      } compactLeading: {
        if let score = scoreParts(context.state.title) {
          Text("\(score.ally)–\(score.enemy)")
            .font(.system(size: 13, weight: .bold, design: .rounded))
            .foregroundStyle(Color(hex: context.attributes.progressViewTint ?? "FF4655"))
        } else {
          islandImageOrLabel(
            imageName: context.state.dynamicIslandImageName,
            maxWidth: 23,
            maxHeight: 23
          )
        }
      } compactTrailing: {
        if let date = timerDate(context.state) {
          Text(date, style: .timer)
            .font(.system(size: 13, weight: .semibold, design: .rounded))
            .monospacedDigit()
            .foregroundStyle(.white)
        } else if let score = scoreParts(context.state.title) {
          Text(score.enemy)
            .font(.system(size: 15, weight: .bold, design: .rounded))
            .foregroundStyle(.red)
        } else {
          Text("LIVE")
            .font(.system(size: 9, weight: .black, design: .rounded))
            .foregroundStyle(.white.opacity(0.72))
        }
      } minimal: {
        if let score = scoreParts(context.state.title) {
          Text("\(score.ally)–\(score.enemy)")
            .font(.system(size: 12, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
        } else {
          islandImageOrLabel(
            imageName: context.state.dynamicIslandImageName,
            maxWidth: 23,
            maxHeight: 23
          )
        }
      }
    }
  }
}
