import Foundation
import Vision
import AppKit

struct OcrBox: Codable {
  let text: String
  let x: Double
  let y: Double
  let w: Double
  let h: Double
}

let args = CommandLine.arguments
if args.count < 2 {
  fputs("Usage: vision-ocr <image-path>\n", stderr)
  exit(1)
}

let url = URL(fileURLWithPath: args[1])
guard let img = NSImage(contentsOf: url),
      let cgImg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  fputs("Failed to load image\n", stderr)
  exit(2)
}

let req = VNRecognizeTextRequest()
req.recognitionLevel = .accurate
req.usesLanguageCorrection = false

let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
do {
  try handler.perform([req])
  var items: [OcrBox] = []
  for obs in req.results ?? [] {
    guard let top = obs.topCandidates(1).first else { continue }
    let box = obs.boundingBox
    // Vision origin is bottom-left; convert y to top-down (0 = top, 1 = bottom)
    let topY = 1.0 - (box.origin.y + box.size.height)
    items.append(OcrBox(
      text: top.string,
      x: Double(box.origin.x),
      y: Double(topY),
      w: Double(box.size.width),
      h: Double(box.size.height)
    ))
  }
  let enc = JSONEncoder()
  if let data = try? enc.encode(items), let str = String(data: data, encoding: .utf8) {
    print(str)
  } else {
    print("[]")
  }
} catch {
  fputs("OCR error: \(error)\n", stderr)
  exit(3)
}
