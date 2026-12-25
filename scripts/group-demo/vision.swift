import Foundation
import Vision
import ImageIO

// 只解析从标准输入传来的单帧，不接触桌面、剪贴板或聊天数据库。
struct Line: Encodable {
    let text: String
    let score: Double
    let box: [Int]
}
struct Page: Encodable {
    let crop: [Int]
    let lines: [Line]
}

let data = FileHandle.standardInput.readDataToEndOfFile()
guard data.count <= 1_500_000,
      let src = CGImageSourceCreateWithData(data as CFData, nil),
      let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
      let width = props[kCGImagePropertyPixelWidth] as? Int,
      let height = props[kCGImagePropertyPixelHeight] as? Int,
      (320...2400).contains(width), (240...2400).contains(height),
      let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(2) }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "en-US"]
request.usesLanguageCorrection = false
let handler = VNImageRequestHandler(cgImage: image, options: [:])
do {
    try handler.perform([request])
    let lines: [Line] = (request.results ?? []).compactMap { result in
        guard let top = result.topCandidates(1).first else { return nil }
        let r = result.boundingBox
        return Line(text: top.string, score: Double(top.confidence), box: [
            Int(r.minX * Double(width)), Int((1 - r.maxY) * Double(height)),
            Int(r.maxX * Double(width)), Int((1 - r.minY) * Double(height)),
        ])
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(Page(crop: [0, 0, width, height], lines: lines)))
} catch { exit(3) }
