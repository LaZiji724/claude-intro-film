// 检查成片：打印轨道信息，并从 MP4 中抽出指定时刻的画面（PNG）
//   inspect <视频> <输出目录> <秒> <秒> ...
import AVFoundation
import Foundation
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
let outDir = URL(fileURLWithPath: args[2])
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

print(String(format: "时长 %.3fs", asset.duration.seconds))
for track in asset.tracks {
  let desc = (track.formatDescriptions.first as! CMFormatDescription)
  let codec = CMFormatDescriptionGetMediaSubType(desc)
  let fourcc = String(bytes: [24, 16, 8, 0].map { UInt8((codec >> $0) & 0xff) }, encoding: .ascii) ?? "?"
  if track.mediaType == .video {
    print(String(format: "视频 %@ %.0f×%.0f · %.2f fps · %.1f Mbps · %d 帧", fourcc, track.naturalSize.width, track.naturalSize.height,
                 track.nominalFrameRate, track.estimatedDataRate / 1e6, Int((track.timeRange.duration.seconds * Double(track.nominalFrameRate)).rounded())))
  } else {
    print(String(format: "音频 %@ · %.0f kbps · %.3fs", fourcc, track.estimatedDataRate / 1e3, track.timeRange.duration.seconds))
  }
}

let gen = AVAssetImageGenerator(asset: asset)
gen.requestedTimeToleranceBefore = .zero
gen.requestedTimeToleranceAfter = .zero
for s in args.dropFirst(3) {
  let t = Double(s)!
  let img = try! gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil)
  let url = outDir.appendingPathComponent(String(format: "v%05.2f.png", t))
  let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, img, nil)
  CGImageDestinationFinalize(dest)
  print(url.path)
}
