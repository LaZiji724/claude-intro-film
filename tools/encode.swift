// 把浏览器逐帧截图编码成 H.264 MP4，并混入配乐 —— 用 macOS 自带的 AVFoundation 硬件编码，不需要 ffmpeg。
// 输入（stdin）：重复的 [UInt32 小端长度][PNG/JPEG 字节]，按帧顺序
import AVFoundation
import CoreGraphics
import Foundation
import ImageIO

var opts: [String: String] = [:]
var argv = CommandLine.arguments.dropFirst().makeIterator()
while let key = argv.next() {
  if key.hasPrefix("--"), let value = argv.next() { opts[String(key.dropFirst(2))] = value }
}
let outPath = opts["out"]!
let fps = Int32(opts["fps"] ?? "60")!
let width = Int(opts["width"] ?? "1920")!
let height = Int(opts["height"] ?? "1080")!
let bitrate = Int(opts["bitrate"] ?? "16000000")!

let outURL = URL(fileURLWithPath: outPath)
try? FileManager.default.removeItem(at: outURL)
let writer = try! AVAssetWriter(outputURL: outURL, fileType: .mp4)

let video = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: width,
  AVVideoHeightKey: height,
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
    AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: bitrate,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoH264EntropyModeKey: AVVideoH264EntropyModeCABAC,
    AVVideoExpectedSourceFrameRateKey: Int(fps),
    AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
    AVVideoAllowFrameReorderingKey: true,
  ],
])
video.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
  kCVPixelBufferWidthKey as String: width,
  kCVPixelBufferHeightKey as String: height,
  kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
])
writer.add(video)

// 配乐：从 WAV 读出 PCM，交给 AAC 编码
var audioInput: AVAssetWriterInput?
var audioOutput: AVAssetReaderTrackOutput?
var audioReader: AVAssetReader?
if let path = opts["audio"], FileManager.default.fileExists(atPath: path) {
  let asset = AVURLAsset(url: URL(fileURLWithPath: path))
  let track = asset.tracks(withMediaType: .audio).first!
  let reader = try! AVAssetReader(asset: asset)
  let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
    AVFormatIDKey: kAudioFormatLinearPCM,
    AVLinearPCMBitDepthKey: 16,
    AVLinearPCMIsFloatKey: false,
    AVLinearPCMIsBigEndianKey: false,
    AVLinearPCMIsNonInterleaved: false,
  ])
  reader.add(output)
  reader.startReading()
  let input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
    AVFormatIDKey: kAudioFormatMPEG4AAC,
    AVSampleRateKey: 48000,
    AVNumberOfChannelsKey: 2,
    AVEncoderBitRateKey: 256_000,
  ])
  input.expectsMediaDataInRealTime = false
  writer.add(input)
  audioInput = input
  audioOutput = output
  audioReader = reader
}

writer.startWriting()
writer.startSession(atSourceTime: .zero)

var audioTime = 0.0
var audioDone = audioInput == nil
func feedAudio(until limit: Double) {
  guard let input = audioInput, let output = audioOutput, !audioDone else { return }
  while audioTime < limit && input.isReadyForMoreMediaData {
    guard let sample = output.copyNextSampleBuffer() else {
      input.markAsFinished()
      audioDone = true
      return
    }
    input.append(sample)
    audioTime = CMTimeAdd(CMSampleBufferGetPresentationTimeStamp(sample), CMSampleBufferGetDuration(sample)).seconds
  }
}

let stdin = FileHandle.standardInput
func readExactly(_ count: Int) -> Data? {
  var data = Data()
  data.reserveCapacity(count)
  while data.count < count {
    let chunk = stdin.readData(ofLength: count - data.count)
    if chunk.isEmpty { return nil }
    data.append(chunk)
  }
  return data
}

let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
var frame: Int64 = 0
while let header = readExactly(4) {
  let length = Int(header.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
  guard let bytes = readExactly(length),
        let source = CGImageSourceCreateWithData(bytes as CFData, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil)
  else { fatalError("第 \(frame) 帧数据损坏") }

  let t = Double(frame) / Double(fps)
  while !video.isReadyForMoreMediaData {
    feedAudio(until: t + 1.0)
    usleep(1000)
  }
  var buffer: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &buffer)
  let pb = buffer!
  CVBufferSetAttachment(pb, kCVImageBufferColorPrimariesKey, kCVImageBufferColorPrimaries_ITU_R_709_2, .shouldPropagate)
  CVBufferSetAttachment(pb, kCVImageBufferTransferFunctionKey, kCVImageBufferTransferFunction_ITU_R_709_2, .shouldPropagate)
  CVBufferSetAttachment(pb, kCVImageBufferYCbCrMatrixKey, kCVImageBufferYCbCrMatrix_ITU_R_709_2, .shouldPropagate)
  CVPixelBufferLockBaseAddress(pb, [])
  let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(pb), width: width, height: height, bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(pb), space: srgb,
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  ctx.interpolationQuality = .high // 截图分辨率更高时（超采样）在这里缩小
  ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(pb, [])
  adaptor.append(pb, withPresentationTime: CMTime(value: frame, timescale: fps))
  frame += 1
  feedAudio(until: t + 0.5)
}

video.markAsFinished()
while !audioDone {
  if audioInput!.isReadyForMoreMediaData { feedAudio(until: .infinity) } else { usleep(1000) }
}
let finished = DispatchSemaphore(value: 0)
writer.finishWriting { finished.signal() }
finished.wait()
if writer.status != .completed {
  print("写入失败：\(String(describing: writer.error))")
  exit(1)
}
print("✓ 编码完成：\(frame) 帧 → \(outPath)")
