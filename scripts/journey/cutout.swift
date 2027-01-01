// Cut the subject out of an image with macOS Vision (the same subject lifting as
// Photos), writing a transparent PNG the size of the original.
//
//   swift scripts/journey/cutout.swift <in.jpg|png> <out.png>
//
// Works best on the wave-3 cutouts, which are generated on flat mid-grey.
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

let args = CommandLine.arguments
guard args.count == 3 else {
    FileHandle.standardError.write("usage: cutout.swift <in> <out.png>\n".data(using: .utf8)!)
    exit(2)
}
let inURL = URL(fileURLWithPath: args[1]), outURL = URL(fileURLWithPath: args[2])
guard let src = CGImageSourceCreateWithURL(inURL as CFURL, nil),
      let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
    FileHandle.standardError.write("cannot read \(inURL.path)\n".data(using: .utf8)!)
    exit(1)
}
let handler = VNImageRequestHandler(cgImage: cg)
let request = VNGenerateForegroundInstanceMaskRequest()
do {
    try handler.perform([request])
    guard let obs = request.results?.first, !obs.allInstances.isEmpty else {
        FileHandle.standardError.write("no subject found in \(inURL.lastPathComponent)\n".data(using: .utf8)!)
        exit(3)
    }
    let buf = try obs.generateMaskedImage(ofInstances: obs.allInstances, from: handler, croppedToInstancesExtent: false)
    let ci = CIImage(cvPixelBuffer: buf)
    let ctx = CIContext()
    guard let out = ctx.createCGImage(ci, from: ci.extent),
          let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
    CGImageDestinationAddImage(dest, out, nil)
    guard CGImageDestinationFinalize(dest) else { exit(1) }
    print("cut \(inURL.lastPathComponent) -> \(outURL.lastPathComponent) (\(obs.allInstances.count) subject(s))")
} catch {
    FileHandle.standardError.write("vision failed: \(error)\n".data(using: .utf8)!)
    exit(1)
}
