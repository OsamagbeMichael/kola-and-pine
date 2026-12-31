// Reads the words on each picture with this Mac's own text reader (Apple Vision). Nothing leaves the Mac.
// Usage: swift tools/read.swift a.jpg b.jpg  ->  one JSON object, file name to words
import Foundation
import Vision

var out: [String: [[String: Any]]] = [:]
for path in CommandLine.arguments.dropFirst() {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US", "fr-FR"]
    request.usesLanguageCorrection = false
    try VNImageRequestHandler(url: URL(fileURLWithPath: path)).perform([request])
    var words: [[String: Any]] = []
    for (segment, line) in (request.results ?? []).enumerated() {
        guard let best = line.topCandidates(1).first else { continue }
        let text = best.string
        let slope = Double(line.topRight.y - line.topLeft.y) / max(0.0001, Double(line.topRight.x - line.topLeft.x))
        var start = text.startIndex
        while start < text.endIndex {
            if text[start].isWhitespace { start = text.index(after: start); continue }
            let end = text[start...].firstIndex(where: { $0.isWhitespace }) ?? text.endIndex
            if let box = try? best.boundingBox(for: start..<end)?.boundingBox {
                words.append(["t": String(text[start..<end]), "s": segment, "c": best.confidence, "slope": slope,
                              "x": box.minX, "y": 1 - box.maxY, "w": box.width, "h": box.height])
            }
            start = end
        }
    }
    out[URL(fileURLWithPath: path).lastPathComponent] = words
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: out))
