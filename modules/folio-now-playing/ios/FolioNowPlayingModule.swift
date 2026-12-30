import AVFoundation
import ExpoAudio
import ExpoModulesCore
import MediaPlayer
import UIKit

/**
 * Animated artwork on the Lock Screen and in Now Playing (iOS 26+), as Apple Music shows it.
 *
 * The catalog has no motion artwork, so the motion is made from the cover itself: a slow, seamless drift and zoom.
 * Nothing is rendered up front. iOS asks for the video only when the animation is actually on screen (and never in
 * Low Power Mode, Low Data Mode, with Reduce Motion or under thermal pressure); the loop is then encoded once, in the
 * background at utility priority with the hardware encoder, and kept in Caches for the next time.
 *
 * expo-audio merges its own updates into the existing Now Playing dictionary, so these keys survive its updates. Both
 * write to NowPlayingBoard (patches/expo-audio), on its way to iOS.
 */
public final class FolioNowPlayingModule: Module {
  private var generation = 0

  public func definition() -> ModuleDefinition {
    Name("FolioNowPlaying")

    Constant("supportsAnimatedArtwork") { () -> Bool in
      if #available(iOS 26.0, *) { return true }
      return false
    }

    // For the iPhone that leaves the song in the Dynamic Island over the open app (NowPlayingBoard).
    Function("setIslandEmptyWhileOpen") { (isEmpty: Bool) in
      DispatchQueue.main.async {
        NowPlayingBoard.shared.emptiesIslandWhileOpen = isEmpty
      }
    }

    AsyncFunction("setAnimatedArtwork") { (artworkId: String, imageUrl: String, promise: Promise) in
      self.generation += 1
      let generation = self.generation
      guard #available(iOS 26.0, *), let url = URL(string: imageUrl), url.scheme == "https" || url.isFileURL else {
        promise.resolve(false)
        return
      }
      Task.detached(priority: .utility) {
        let image = await ArtworkLoop.loadImage(url)
        await MainActor.run {
          guard let image, generation == self.generation else {
            promise.resolve(false)
            return
          }
          ArtworkLoop.publish(artworkId: artworkId, image: image)
          promise.resolve(true)
        }
      }
    }.runOnQueue(.main)

    Function("clearAnimatedArtwork") {
      DispatchQueue.main.async {
        self.generation += 1
        if #available(iOS 26.0, *) { ArtworkLoop.clear() }
      }
    }
  }
}

private final class EncodingProgress {
  var frame = 0
  var finished = false
}

@available(iOS 26.0, *)
enum ArtworkLoop {
  static let fps = 24
  static let seconds = 12
  static let keptVideos = 24

  static func loadImage(_ url: URL) async -> CGImage? {
    do {
      let data: Data
      if url.isFileURL {
        data = try Data(contentsOf: url)
      } else {
        var request = URLRequest(url: url)
        request.timeoutInterval = 15
        data = try await URLSession.shared.data(for: request).0
      }
      guard let image = UIImage(data: data)?.cgImage else { return nil }
      return downscaled(image, maxSide: 1200)
    } catch {
      return nil
    }
  }

  /// Call on the main thread.
  static func publish(artworkId: String, image: CGImage) {
    let board = NowPlayingBoard.shared
    var info = board.nowPlayingInfo ?? [:]
    info[MPNowPlayingInfoProperty1x1AnimatedArtwork] = artwork(id: artworkId, image: image, aspect: 1)
    info[MPNowPlayingInfoProperty3x4AnimatedArtwork] = artwork(id: artworkId, image: image, aspect: 3.0 / 4.0)
    board.nowPlayingInfo = info
  }

  /// Call on the main thread.
  static func clear() {
    let board = NowPlayingBoard.shared
    guard var info = board.nowPlayingInfo else { return }
    info.removeValue(forKey: MPNowPlayingInfoProperty1x1AnimatedArtwork)
    info.removeValue(forKey: MPNowPlayingInfoProperty3x4AnimatedArtwork)
    board.nowPlayingInfo = info
  }

  static func artwork(id: String, image: CGImage, aspect: CGFloat) -> MPMediaItemAnimatedArtwork {
    let variant = aspect == 1 ? "1x1" : "3x4"
    return MPMediaItemAnimatedArtwork(
      artworkID: "velason:" + id + ":" + variant,
      previewImageRequestHandler: { size in
        // The preview is the loop's first frame, so the animation starts without a jump.
        renderFrame(image, size: fitted(size, aspect: aspect, maxWidth: 1024), phase: 0).map { UIImage(cgImage: $0) }
      },
      videoAssetFileURLRequestHandler: { size in
        try? await renderVideo(image, name: id + "-" + variant, size: fitted(size, aspect: aspect, maxWidth: 720))
      }
    )
  }

  /// The pixel size to render: the requested size with the variant's exact aspect ratio, capped and kept even.
  static func fitted(_ requested: CGSize, aspect: CGFloat, maxWidth: CGFloat) -> CGSize {
    let base = requested.width > 0 ? requested.width : (requested.height > 0 ? requested.height * aspect : maxWidth)
    let width = (min(base, maxWidth) / 16).rounded(.down) * 16
    let height = ((width / aspect) / 2).rounded() * 2
    return CGSize(width: max(width, 160), height: max(height, 160 / aspect))
  }

  static func downscaled(_ image: CGImage, maxSide: Int) -> CGImage {
    let side = max(image.width, image.height)
    guard side > maxSide else { return image }
    let scale = CGFloat(maxSide) / CGFloat(side)
    let size = CGSize(width: (CGFloat(image.width) * scale).rounded(), height: (CGFloat(image.height) * scale).rounded())
    guard let context = bitmapContext(width: Int(size.width), height: Int(size.height), data: nil, bytesPerRow: 0) else { return image }
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(origin: .zero, size: size))
    return context.makeImage() ?? image
  }

  static func bitmapContext(width: Int, height: Int, data: UnsafeMutableRawPointer?, bytesPerRow: Int) -> CGContext? {
    CGContext(data: data, width: width, height: height, bitsPerComponent: 8, bytesPerRow: bytesPerRow,
              space: CGColorSpaceCreateDeviceRGB(),
              bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
  }

  /// One frame of the loop. `phase` runs from 0 to 2π over the loop, so the last frame flows into the first.
  static func draw(_ image: CGImage, in context: CGContext, size: CGSize, phase: CGFloat) {
    let imageWidth = CGFloat(image.width)
    let imageHeight = CGFloat(image.height)
    let fill = max(size.width / imageWidth, size.height / imageHeight)
    let zoom = 1.1 + 0.05 * sin(phase)
    let width = imageWidth * fill * zoom
    let height = imageHeight * fill * zoom
    let driftX = (width - size.width) / 2 * 0.35 * cos(phase)
    let driftY = (height - size.height) / 2 * 0.5 * sin(2 * phase)
    context.setFillColor(UIColor.black.cgColor)
    context.fill(CGRect(origin: .zero, size: size))
    context.interpolationQuality = .medium
    context.draw(image, in: CGRect(x: (size.width - width) / 2 + driftX, y: (size.height - height) / 2 + driftY, width: width, height: height))
  }

  static func renderFrame(_ image: CGImage, size: CGSize, phase: CGFloat) -> CGImage? {
    guard let context = bitmapContext(width: Int(size.width), height: Int(size.height), data: nil, bytesPerRow: 0) else { return nil }
    draw(image, in: context, size: size, phase: phase)
    return context.makeImage()
  }

  static func cacheDirectory() throws -> URL {
    let caches = try FileManager.default.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let directory = caches.appendingPathComponent("VelasonAnimatedArtwork", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory
  }

  static func renderVideo(_ image: CGImage, name: String, size: CGSize) async throws -> URL {
    let safe = String(name.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) ? Character($0) : "_" }.prefix(96))
    let width = Int(size.width)
    let height = Int(size.height)
    let directory = try cacheDirectory()
    let url = directory.appendingPathComponent("\(safe)-\(width)x\(height).mp4")
    if FileManager.default.fileExists(atPath: url.path) { return url }

    let temporary = directory.appendingPathComponent(UUID().uuidString + ".mp4")
    let writer = try AVAssetWriter(outputURL: temporary, fileType: .mp4)
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: width,
      AVVideoHeightKey: height,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 2_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoMaxKeyFrameIntervalKey: fps * 2,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: width,
      kCVPixelBufferHeightKey as String: height,
      kCVPixelBufferCGImageCompatibilityKey as String: true,
      kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
    ])
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? CocoaError(.fileWriteUnknown) }
    writer.startSession(atSourceTime: .zero)

    let frames = fps * seconds
    let queue = DispatchQueue(label: "app.velason.animated-artwork", qos: .utility)
    let progress = EncodingProgress()
    try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
      func finish(_ error: Error?) {
        guard !progress.finished else { return }
        progress.finished = true
        input.markAsFinished()
        if let error { continuation.resume(throwing: error) } else { continuation.resume() }
      }
      input.requestMediaDataWhenReady(on: queue) {
        while input.isReadyForMoreMediaData && progress.frame < frames && !progress.finished {
          var buffer: CVPixelBuffer?
          guard let pool = adaptor.pixelBufferPool,
                CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer) == kCVReturnSuccess,
                let pixels = buffer else {
            finish(writer.error ?? CocoaError(.fileWriteUnknown))
            return
          }
          CVPixelBufferLockBaseAddress(pixels, [])
          if let context = bitmapContext(width: width, height: height, data: CVPixelBufferGetBaseAddress(pixels),
                                         bytesPerRow: CVPixelBufferGetBytesPerRow(pixels)) {
            draw(image, in: context, size: size, phase: 2 * .pi * CGFloat(progress.frame) / CGFloat(frames))
          }
          CVPixelBufferUnlockBaseAddress(pixels, [])
          if !adaptor.append(pixels, withPresentationTime: CMTime(value: CMTimeValue(progress.frame), timescale: CMTimeScale(fps))) {
            finish(writer.error ?? CocoaError(.fileWriteUnknown))
            return
          }
          progress.frame += 1
        }
        if progress.frame >= frames { finish(nil) }
      }
    }
    await writer.finishWriting()
    guard writer.status == .completed else {
      try? FileManager.default.removeItem(at: temporary)
      throw writer.error ?? CocoaError(.fileWriteUnknown)
    }
    try? FileManager.default.removeItem(at: url)
    try FileManager.default.moveItem(at: temporary, to: url)
    prune(directory)
    return url
  }

  /// Keeps the most recent loops only.
  static func prune(_ directory: URL) {
    let manager = FileManager.default
    guard let files = try? manager.contentsOfDirectory(at: directory, includingPropertiesForKeys: [.contentModificationDateKey]) else { return }
    let dated = files.filter { $0.pathExtension == "mp4" }.map { file in
      (file, (try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast)
    }.sorted { $0.1 > $1.1 }
    for (file, _) in dated.dropFirst(keptVideos) { try? manager.removeItem(at: file) }
  }
}
