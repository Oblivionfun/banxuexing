import Foundation
import ImageIO
import PDFKit
import Vision

// 仅处理命令行列出的本机文件，识别正文只保存在指定的新文件中。
private let edge: CGFloat = 2400
private let maxPages = 200
private let maxBytes = 100 * 1024 * 1024

private func report(_ message: String) {
    FileHandle.standardError.write(Data((message + "\n").utf8))
}

private struct Problem: Error {
    let message: String
    init(_ message: String) { self.message = message }
}

private func pageImage(_ page: PDFPage) -> CGImage? {
    let box = page.bounds(for: .cropBox)
    let dimension = max(box.width, box.height)
    guard dimension.isFinite, dimension > 0, box.width > 0, box.height > 0 else { return nil }
    let scale = edge / dimension
    let width = ceil(box.width * scale), height = ceil(box.height * scale)
    guard width > 0, height > 0, width <= edge + 1, height <= edge + 1,
          let context = CGContext(data: nil, width: Int(width), height: Int(height),
                                  bitsPerComponent: 8, bytesPerRow: 0,
                                  space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.scaleBy(x: scale, y: scale)
    page.draw(with: .cropBox, to: context)
    return context.makeImage()
}

private func photo(_ url: URL) -> CGImage? {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let kind = CGImageSourceGetType(src) as String?,
          kind == "public.jpeg" || kind == "public.png" else { return nil }
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: Int(edge),
        kCGImageSourceCreateThumbnailWithTransform: true,
    ]
    return CGImageSourceCreateThumbnailAtIndex(src, 0, options as CFDictionary)
}

private func recognize(_ image: CGImage) throws -> (lines: [String], low: Int) {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["zh-Hans", "en-US"]
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    let candidates = (request.results ?? []).compactMap { $0.topCandidates(1).first }
    return (candidates.map(\.string), candidates.filter { $0.confidence < 0.65 }.count)
}

private func run() throws {
    let args = Array(CommandLine.arguments.dropFirst())
    guard args.count >= 2, args.count <= maxPages + 1 else { throw Problem("请指定输出路径和 1 至 200 个输入文件。") }
    let destination = URL(fileURLWithPath: args[0])
    guard destination.pathExtension.lowercased() == "txt",
          !FileManager.default.fileExists(atPath: destination.path) else {
        throw Problem("输出须为尚不存在的 .txt 文件。请选择新文件名。")
    }

    var output = "学习笔记 · 本机识别稿\n请对照原件核对手写文字、向量箭头、负号、分数、根号和图形。上传或组卷前请移除个人信息。\n"
    var count = 0, found = 0
    for (index, path) in args.dropFirst().enumerated() {
        let url = URL(fileURLWithPath: path)
        let source = "资料 \(index + 1)"
        let name = url.lastPathComponent.components(separatedBy: .controlCharacters).joined(separator: " ")
        guard let values = try? url.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey]),
              values.isRegularFile == true, let size = values.fileSize, size > 0, size <= maxBytes else {
            throw Problem("\(source) 无法读取、为空或超过 100 MB。")
        }
        let document: PDFDocument?
        switch url.pathExtension.lowercased() {
        case "pdf":
            guard let pdf = PDFDocument(url: url), !pdf.isLocked, pdf.pageCount > 0 else {
                throw Problem("\(source) 无法打开，请确认 PDF 完整且已解锁。")
            }
            document = pdf
        case "jpg", "jpeg", "png":
            document = nil
        default:
            throw Problem("\(source) 格式不支持，请选择 PDF、JPG 或 PNG。")
        }

        let pages = document?.pageCount ?? 1
        guard pages <= maxPages - count else { throw Problem("单次最多处理 \(maxPages) 页，请分批识别。") }
        for n in 0..<pages {
            count += 1
            let label = "第 \(n + 1)/\(pages) 页"
            output += "\n【\(source) · \(name) · \(label)】\n"
            autoreleasepool {
                let image: CGImage?
                if let document { image = document.page(at: n).flatMap(pageImage) }
                else { image = photo(url) }
                guard let image, let result = try? recognize(image), !result.lines.isEmpty else {
                    output += "【识别警告】未能识别文字，请查看原件并手动补录。\n"
                    report("\(source) \(label) 未识别到文字")
                    return
                }
                found += 1
                let low = result.low > 0 ? "，其中 \(result.low) 处置信度偏低" : ""
                output += "【待校对】手写与数学公式可能有误\(low)。\n"
                output += result.lines.joined(separator: "\n") + "\n"
                report("\(source) \(label) 识别 \(result.lines.count) 个文本块\(low)")
            }
        }
    }
    try Data(output.utf8).write(to: destination, options: .withoutOverwriting)
    report("已检出文字 \(found)/\(count) 页。请逐页校对，尤其是手写公式。")
}

umask(0o077)
do { try run() }
catch let error as Problem { report(error.message); exit(2) }
catch { report("无法写入识别稿，请检查目标目录权限和文件名。"); exit(1) }
