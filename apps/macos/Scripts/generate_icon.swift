import Cocoa

// Generates a crisp tactical CS 1.6 Arena 1024x1024 PNG icon via CoreGraphics
let size = 1024
let outPath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon-1024.png"

let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: size,
    pixelsHigh: size,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
)!

NSGraphicsContext.saveGraphicsState()
let ctx = NSGraphicsContext(bitmapImageRep: rep)!
NSGraphicsContext.current = ctx
let cg = ctx.cgContext

let rect = CGRect(x: 0, y: 0, width: size, height: size)
let radius: CGFloat = 210
let bgPath = CGPath(roundedRect: rect.insetBy(dx: 24, dy: 24), cornerWidth: radius, cornerHeight: radius, transform: nil)
cg.addPath(bgPath)
cg.clip()

// Dark tactical military slate gradient
let colors = [
    CGColor(red: 0.08, green: 0.11, blue: 0.14, alpha: 1.0),
    CGColor(red: 0.16, green: 0.19, blue: 0.15, alpha: 1.0),
    CGColor(red: 0.06, green: 0.07, blue: 0.09, alpha: 1.0)
] as CFArray
let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0.0, 0.55, 1.0])!
cg.drawLinearGradient(gradient, start: CGPoint(x: 0, y: size), end: CGPoint(x: size, y: 0), options: [])

// Outer olive-gold border
cg.resetClip()
cg.setStrokeColor(CGColor(red: 0.96, green: 0.72, blue: 0.25, alpha: 0.92))
cg.setLineWidth(20)
cg.addPath(bgPath)
cg.strokePath()

// Crosshair reticle ring
let center = CGPoint(x: 512, y: 540)
cg.setStrokeColor(CGColor(red: 0.30, green: 0.94, blue: 0.35, alpha: 0.85))
cg.setLineWidth(18)
cg.strokeEllipse(in: CGRect(x: center.x - 190, y: center.y - 190, width: 380, height: 380))

// Reticle ticks
let tickLen: CGFloat = 75
let gap: CGFloat = 145
let ticks: [(CGPoint, CGPoint)] = [
    (CGPoint(x: center.x, y: center.y + gap), CGPoint(x: center.x, y: center.y + gap + tickLen)),
    (CGPoint(x: center.x, y: center.y - gap), CGPoint(x: center.x, y: center.y - gap - tickLen)),
    (CGPoint(x: center.x - gap, y: center.y), CGPoint(x: center.x - gap - tickLen, y: center.y)),
    (CGPoint(x: center.x + gap, y: center.y), CGPoint(x: center.x + gap + tickLen, y: center.y)),
]
cg.setLineCap(.round)
for (a, b) in ticks {
    cg.move(to: a)
    cg.addLine(to: b)
    cg.strokePath()
}

// Center amber text "CS"
let csAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 210, weight: .black),
    .foregroundColor: NSColor(red: 0.96, green: 0.73, blue: 0.26, alpha: 1.0)
]
let csText = NSAttributedString(string: "CS", attributes: csAttrs)
let csSize = csText.size()
csText.draw(at: CGPoint(x: (CGFloat(size) - csSize.width) / 2, y: center.y - csSize.height / 2))

// Bottom badge "1.6 ARENA"
let subAttrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.monospacedSystemFont(ofSize: 82, weight: .bold),
    .foregroundColor: NSColor(red: 0.90, green: 0.92, blue: 0.86, alpha: 0.95)
]
let subText = NSAttributedString(string: "1.6 ARENA", attributes: subAttrs)
let subSize = subText.size()
subText.draw(at: CGPoint(x: (CGFloat(size) - subSize.width) / 2, y: 120))

NSGraphicsContext.restoreGraphicsState()

if let png = rep.representation(using: .png, properties: [:]) {
    try png.write(to: URL(fileURLWithPath: outPath))
} else {
    fputs("Failed to generate PNG\n", stderr)
    exit(1)
}
