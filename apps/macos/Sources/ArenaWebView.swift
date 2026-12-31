import Cocoa
import WebKit

final class ArenaWebView: WKWebView {
    var onNativeEscapePressed: (() -> Void)?
    var onNativeToggleFullscreen: (() -> Void)?
    var onNativePointerDelta: ((Double, Double) -> Void)?
    var isNativePointerLocked = false

    private var lastWarpScreenPoint: CGPoint?
    private var suppressNextDelta = false

    deinit {
        if isNativePointerLocked {
            CGAssociateMouseAndMouseCursorPosition(boolean_t(1))
            NSCursor.unhide()
        }
    }

    override var acceptsFirstResponder: Bool { true }

    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)

        // Cmd+F toggles fullscreen
        if flags.contains(.command), event.charactersIgnoringModifiers?.lowercased() == "f" {
            onNativeToggleFullscreen?()
            return true
        }

        // Allow Cmd+Q / Cmd+W / Cmd+M / Cmd+H to pass through to AppKit menu
        if flags.contains(.command) {
            return super.performKeyEquivalent(with: event)
        }

        // Forward Escape & Tab directly to JS without triggering NSBeep or exiting fullscreen
        if event.keyCode == 53 { // Escape
            if !event.isARepeat {
                forwardKeyToJS(event, type: "keydown")
                onNativeEscapePressed?()
            }
            return true
        }
        if event.keyCode == 48 { // Tab
            if !event.isARepeat {
                forwardKeyToJS(event, type: "keydown")
            }
            return true
        }

        // Note: Do NOT swallow Ctrl+key in performKeyEquivalent, otherwise WKWebView never receives Ctrl+W/A/S/D keydown!
        // Instead let WKWebView handle normal keyDown and silence NSBeep via noResponder/cancelOperation.
        return super.performKeyEquivalent(with: event)
    }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { // Escape: never beep or cancel NSWindow fullscreen; send to web pause/buy menu
            if !event.isARepeat {
                forwardKeyToJS(event, type: "keydown")
                onNativeEscapePressed?()
            }
            return
        }
        if event.keyCode == 48 { // Tab: prevent macOS focus ring shift; forward to web scoreboard
            if !event.isARepeat {
                forwardKeyToJS(event, type: "keydown")
            }
            return
        }

        super.keyDown(with: event)
    }

    override func keyUp(with event: NSEvent) {
        if event.keyCode == 53 {
            forwardKeyToJS(event, type: "keyup")
            return
        }
        if event.keyCode == 48 {
            forwardKeyToJS(event, type: "keyup")
            return
        }
        super.keyUp(with: event)
    }

    // Prevent AppKit from beeping on unhandled key equivalents or keys
    override func noResponder(for eventSelector: Selector) {
        if eventSelector == #selector(NSResponder.keyDown(with:)) ||
           eventSelector == #selector(NSResponder.cancelOperation(_:)) {
            return
        }
        super.noResponder(for: eventSelector)
    }

    override func cancelOperation(_ sender: Any?) {
        // Swallow Escape / Cmd+. so AppKit never beeps or exits fullscreen unexpectedly
    }

    override func mouseMoved(with event: NSEvent) {
        if isNativePointerLocked {
            handleLockedMouseDelta(event)
            return
        }
        super.mouseMoved(with: event)
    }

    override func mouseDragged(with event: NSEvent) {
        if isNativePointerLocked {
            handleLockedMouseDelta(event)
            return
        }
        super.mouseDragged(with: event)
    }

    override func rightMouseDragged(with event: NSEvent) {
        if isNativePointerLocked {
            handleLockedMouseDelta(event)
            return
        }
        super.rightMouseDragged(with: event)
    }

    override func otherMouseDragged(with event: NSEvent) {
        if isNativePointerLocked {
            handleLockedMouseDelta(event)
            return
        }
        super.otherMouseDragged(with: event)
    }

    func setNativePointerLocked(_ locked: Bool) {
        guard isNativePointerLocked != locked else { return }
        isNativePointerLocked = locked

        if locked {
            CGAssociateMouseAndMouseCursorPosition(boolean_t(0))
            NSCursor.hide()
            recenterCursorInWindow()
        } else {
            lastWarpScreenPoint = nil
            suppressNextDelta = false
            CGAssociateMouseAndMouseCursorPosition(boolean_t(1))
            NSCursor.unhide()
        }
    }

    private func handleLockedMouseDelta(_ event: NSEvent) {
        if suppressNextDelta {
            suppressNextDelta = false
            return
        }
        let dx = Double(event.deltaX)
        let dy = Double(event.deltaY)
        if dx != 0 || dy != 0 {
            onNativePointerDelta?(dx, dy)
        }
    }

    private func recenterCursorInWindow() {
        guard let window = self.window, let screen = window.screen ?? NSScreen.main else { return }
        let frame = window.frame
        let centerAppKit = CGPoint(x: frame.midX, y: frame.midY)
        // CGWarpMouseCursorPosition uses top-left origin of primary screen
        let primaryHeight = NSScreen.screens.first?.frame.height ?? screen.frame.height
        let cgPoint = CGPoint(x: centerAppKit.x, y: primaryHeight - centerAppKit.y)
        lastWarpScreenPoint = cgPoint
        suppressNextDelta = true
        CGWarpMouseCursorPosition(cgPoint)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) { [weak self] in
            self?.suppressNextDelta = false
        }
    }

    private func forwardKeyToJS(_ event: NSEvent, type: String) {
        let info = Self.jsKeyInfo(for: event)
        let flags = event.modifierFlags
        let js = String(
            format: "window.__cs16DispatchKeyEvent && window.__cs16DispatchKeyEvent(%@, %@, %@, %d, %@, %@, %@, %@);",
            Self.jsString(type),
            Self.jsString(info.code),
            Self.jsString(info.key),
            info.keyCode,
            flags.contains(.shift) ? "true" : "false",
            flags.contains(.control) ? "true" : "false",
            flags.contains(.option) ? "true" : "false",
            flags.contains(.command) ? "true" : "false"
        )
        evaluateJavaScript(js, completionHandler: nil)
    }

    private static func jsString(_ str: String) -> String {
        let escaped = str
            .replacingOccurrences(of: "\\", with: "\\\\")
            .replacingOccurrences(of: "\"", with: "\\\"")
        return "\"\(escaped)\""
    }

    private static func jsKeyInfo(for event: NSEvent) -> (code: String, key: String, keyCode: Int) {
        switch event.keyCode {
        case 53: return ("Escape", "Escape", 27)
        case 48: return ("Tab", "Tab", 9)
        default:
            let ch = event.charactersIgnoringModifiers ?? ""
            return (ch, ch, Int(event.keyCode))
        }
    }
}
