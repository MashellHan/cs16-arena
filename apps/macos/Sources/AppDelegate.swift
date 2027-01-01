import Cocoa
import WebKit

final class ArenaWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }

    override func cancelOperation(_ sender: Any?) {
        // Prevent Esc from exiting fullscreen or triggering AppKit beep
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    private var window: ArenaWindow!
    private var webView: ArenaWebView!
    private var server: LocalStaticServer?
    private var localPort: UInt16 = 0
    private var webKitNativePointerLocked = false
    private var pendingMouseDX: Double = 0
    private var pendingMouseDY: Double = 0
    private var flushTimer: DispatchSourceTimer?
    private var webContentCrashTimestamps: [TimeInterval] = []
    private static let maxAutoReloadsPerWindow = 3
    private static let crashWindowSec: TimeInterval = 30.0

    func applicationDidFinishLaunching(_ notification: Notification) {
        setupMainMenu()

        guard let webDistURL = resolveWebDistURL() else {
            showFatalAlert(
                title: "Missing Web Assets",
                message: "Could not locate apps/web-classic/dist inside CS 1.6 Arena.app or repository."
            )
            NSApp.terminate(nil)
            return
        }

        do {
            let srv = LocalStaticServer(rootURL: webDistURL)
            localPort = try srv.start()
            server = srv
        } catch {
            showFatalAlert(
                title: "Local Server Error",
                message: "Failed to start loopback asset server: \(error.localizedDescription)"
            )
            NSApp.terminate(nil)
            return
        }

        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.isElementFullscreenEnabled = true
        config.userContentController.add(self, name: "cs16Native")

        let bridgeScript = WKUserScript(
            source: PointerLockBridgeScript.source,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(bridgeScript)

        let initialRect = NSRect(x: 0, y: 0, width: 1280, height: 800)
        window = ArenaWindow(
            contentRect: initialRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "CS 1.6 Classic Arena"
        window.minSize = NSSize(width: 960, height: 600)
        window.collectionBehavior = [.fullScreenPrimary]
        window.backgroundColor = NSColor(red: 0.06, green: 0.08, blue: 0.10, alpha: 1.0)
        window.center()
        window.delegate = self

        webView = ArenaWebView(frame: window.contentView!.bounds, configuration: config)
        if #available(macOS 13.3, *) {
            webView.isInspectable = true
        }
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        webView.onNativeToggleFullscreen = { [weak self] in
            self?.window.toggleFullScreen(nil)
        }
        webView.onNativeEscapePressed = { [weak self] in
            self?.releaseNativePointerLock()
        }
        webView.onNativePointerDelta = { [weak self] dx, dy in
            self?.queueMouseDelta(dx: dx, dy: dy)
        }

        window.contentView = webView
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)

        startMouseFlushTimer()

        if let url = URL(string: "http://127.0.0.1:\(localPort)/index.html") {
            webView.load(URLRequest(url: url))
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        releaseNativePointerLock()
        flushTimer?.cancel()
        flushTimer = nil
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "cs16Native")
        webView?.uiDelegate = nil
        webView?.navigationDelegate = nil
        server?.stop()
        server = nil
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationDidResignActive(_ notification: Notification) {
        releaseNativePointerLock()
    }

    func windowDidResignKey(_ notification: Notification) {
        releaseNativePointerLock()
    }

    func windowWillExitFullScreen(_ notification: Notification) {
        releaseNativePointerLock()
    }

    // MARK: - WKUIDelegate (Pointer Lock & Alerts)

    @objc(_webViewDidRequestPointerLock:completionHandler:)
    func webView(_ webView: WKWebView, didRequestPointerLock completionHandler: @escaping (Bool) -> Void) {
        webKitNativePointerLocked = true
        completionHandler(true)
    }

    @objc(_webViewRequestPointerLock:)
    func webViewRequestPointerLock(_ webView: WKWebView) {
        webKitNativePointerLocked = true
    }

    @objc(_webViewDidLosePointerLock:)
    func webViewDidLosePointerLock(_ webView: WKWebView) {
        webKitNativePointerLocked = false
        releaseNativePointerLock()
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = NSAlert()
        alert.messageText = "CS 1.6 Classic Arena"
        alert.informativeText = message
        alert.runModal()
        completionHandler()
    }

    func webView(
        _ webView: WKWebView,
        runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping ([URL]?) -> Void
    ) {
        releaseNativePointerLock()
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.resolvesAliases = true
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        window.makeFirstResponder(webView)
        if ProcessInfo.processInfo.environment["CS16_DIAG_AUTOSTART"] == "1" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
                self?.webView?.evaluateJavaScript(
                    "document.getElementById('start-btn')?.click();",
                    completionHandler: nil
                )
            }
            for sec in [14.0, 22.0] {
                DispatchQueue.main.asyncAfter(deadline: .now() + sec) { [weak self] in
                    self?.dumpDiagnosticSnapshot(sec: Int(sec))
                }
            }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        logDiag("[WKNavigation] didFail: \(error.localizedDescription)")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        logDiag("[WKNavigation] didFailProvisional: \(error.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        releaseNativePointerLock()
        let now = Date().timeIntervalSince1970
        webContentCrashTimestamps = webContentCrashTimestamps.filter { now - $0 < Self.crashWindowSec }
        webContentCrashTimestamps.append(now)

        if webContentCrashTimestamps.count > Self.maxAutoReloadsPerWindow {
            logDiag("[WKWebView] WebContent process terminated repeatedly (\(webContentCrashTimestamps.count)x in \(Int(Self.crashWindowSec))s); stopping auto-reload.")
            showFatalAlert(
                title: "Engine Process Crashed",
                message: "The WebContent renderer crashed repeatedly within 30 seconds. Please restart CS 1.6 Arena or switch to the Software renderer."
            )
            return
        }

        logDiag("[WKWebView] WebContent process terminated (\(webContentCrashTimestamps.count)/\(Self.maxAutoReloadsPerWindow)); reloading launcher.")
        if let url = URL(string: "http://127.0.0.1:\(localPort)/index.html") {
            webView.load(URLRequest(url: url))
        }
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "cs16Native",
              let dict = message.body as? [String: Any],
              let type = dict["type"] as? String else { return }

        switch type {
        case "console":
            let level = (dict["level"] as? String) ?? "log"
            let text = (dict["text"] as? String) ?? ""
            if level == "error" || ProcessInfo.processInfo.environment["CS16_DIAG_LOG"] != nil {
                logDiag("[JS:\(level)] \(text)")
            }
        case "requestPointerLock":
            // If native WebKit pointer lock didn't engage, activate CGAssociateMouseAndMouseCursorPosition fallback
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.03) { [weak self] in
                guard let self = self, self.window != nil, self.webView != nil else { return }
                if !self.webKitNativePointerLocked && self.window.isKeyWindow && NSApp.isActive {
                    self.engageNativePointerLock()
                }
            }
        case "exitPointerLock":
            webKitNativePointerLocked = false
            releaseNativePointerLock()
        case "ready":
            window.makeFirstResponder(webView)
        default:
            break
        }
    }

    // MARK: - Native Pointer Lock Fallback

    private func engageNativePointerLock() {
        webView.setNativePointerLocked(true)
        webView.evaluateJavaScript("window.__cs16SetNativePointerLock && window.__cs16SetNativePointerLock(true);", completionHandler: nil)
    }

    private func releaseNativePointerLock() {
        pendingMouseDX = 0
        pendingMouseDY = 0
        if webView != nil && webView.isNativePointerLocked {
            webView.setNativePointerLocked(false)
            webView.evaluateJavaScript("window.__cs16SetNativePointerLock && window.__cs16SetNativePointerLock(false);", completionHandler: nil)
        }
    }

    private func queueMouseDelta(dx: Double, dy: Double) {
        pendingMouseDX += dx
        pendingMouseDY += dy
    }

    private func startMouseFlushTimer() {
        let timer = DispatchSource.makeTimerSource(queue: DispatchQueue.main)
        timer.schedule(deadline: .now(), repeating: .milliseconds(8), leeway: .milliseconds(2))
        timer.setEventHandler { [weak self] in
            guard let self = self else { return }
            guard self.webView.isNativePointerLocked else { return }
            let dx = self.pendingMouseDX
            let dy = self.pendingMouseDY
            if dx != 0 || dy != 0 {
                self.pendingMouseDX = 0
                self.pendingMouseDY = 0
                let js = String(format: "window.__cs16InjectMouseDelta && window.__cs16InjectMouseDelta(%.3f, %.3f);", dx, dy)
                self.webView.evaluateJavaScript(js, completionHandler: nil)
            }
        }
        timer.resume()
        flushTimer = timer
    }

    // MARK: - Menus & Resources

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About CS 1.6 Arena", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide CS 1.6 Arena", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit CS 1.6 Arena", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu

        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "View")
        let fsItem = NSMenuItem(title: "Toggle Full Screen", action: #selector(toggleFullScreenMenu(_:)), keyEquivalent: "f")
        fsItem.keyEquivalentModifierMask = [.command]
        viewMenu.addItem(fsItem)
        let reloadItem = NSMenuItem(title: "Reload Game", action: #selector(reloadGameMenu(_:)), keyEquivalent: "r")
        reloadItem.keyEquivalentModifierMask = [.command]
        viewMenu.addItem(reloadItem)
        viewMenuItem.submenu = viewMenu

        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenuItem.submenu = windowMenu

        NSApp.mainMenu = mainMenu
    }

    @objc private func toggleFullScreenMenu(_ sender: Any?) {
        window?.toggleFullScreen(sender)
    }

    @objc private func reloadGameMenu(_ sender: Any?) {
        releaseNativePointerLock()
        if let url = URL(string: "http://127.0.0.1:\(localPort)/index.html") {
            webView?.load(URLRequest(url: url))
        }
    }

    private func resolveWebDistURL() -> URL? {
        let fm = FileManager.default
        if let resourceURL = Bundle.main.resourceURL {
            let bundled = resourceURL.appendingPathComponent("web", isDirectory: true)
            if fm.fileExists(atPath: bundled.appendingPathComponent("index.html").path) {
                return bundled
            }
        }
        // Fallback when running binary directly from repo during development (prefer Classic V3, then V2)
        let cwd = URL(fileURLWithPath: fm.currentDirectoryPath)
        let classicDist = cwd.appendingPathComponent("apps/web-classic/dist", isDirectory: true)
        if fm.fileExists(atPath: classicDist.appendingPathComponent("index.html").path) {
            return classicDist
        }
        let legacyDist = cwd.appendingPathComponent("apps/web/dist", isDirectory: true)
        if fm.fileExists(atPath: legacyDist.appendingPathComponent("index.html").path) {
            return legacyDist
        }
        return nil
    }

    private func showFatalAlert(title: String, message: String) {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = title
        alert.informativeText = message
        alert.runModal()
    }

    private func logDiag(_ line: String) {
        let msg = "\(line)\n"
        fputs(msg, stderr)
        if let logPath = ProcessInfo.processInfo.environment["CS16_DIAG_LOG"], !logPath.isEmpty {
            if let data = msg.data(using: .utf8) {
                if FileManager.default.fileExists(atPath: logPath),
                   let fh = try? FileHandle(forWritingTo: URL(fileURLWithPath: logPath)) {
                    _ = try? fh.seekToEnd()
                    try? fh.write(contentsOf: data)
                    try? fh.close()
                } else {
                    try? data.write(to: URL(fileURLWithPath: logPath))
                }
            }
        }
    }

    private func dumpDiagnosticSnapshot(sec: Int) {
        logDiag("[DIAG_TICK t=\(sec)s]")
        let js = """
        (() => {
          const c = document.getElementById('canvas');
          const stage = document.getElementById('game-stage');
          const logs = (document.getElementById('console-log-box')?.textContent || '').split('\\n').slice(-25).join('\\n');
          let glInfo = 'no-canvas';
          if (c) {
            const gl2 = c.getContext('webgl2');
            const gl1 = c.getContext('webgl');
            const d2 = c.getContext('2d');
            glInfo = `size=${c.width}x${c.height} css=${c.clientWidth}x${c.clientHeight} gl2=${!!gl2} gl1=${!!gl1} c2d=${!!d2}`;
          }
          return JSON.stringify({
            stageActive: stage?.classList.contains('active'),
            glInfo,
            logsTail: logs
          });
        })();
        """
        webView?.evaluateJavaScript(js) { [weak self] result, err in
            if let err = err {
                self?.logDiag("[DIAG_SNAP_ERR t=\(sec)s] \(err.localizedDescription)")
            } else if let str = result as? String {
                self?.logDiag("[DIAG_SNAP t=\(sec)s] \(str)")
            }
        }
        if (sec == 14 || sec == 22),
           let snapDir = ProcessInfo.processInfo.environment["CS16_DIAG_SNAPSHOT_DIR"], !snapDir.isEmpty {
            webView?.takeSnapshot(with: nil) { [weak self] image, err in
                if let img = image, let tiff = img.tiffRepresentation,
                   let rep = NSBitmapImageRep(data: tiff),
                   let png = rep.representation(using: .png, properties: [:]) {
                    let outURL = URL(fileURLWithPath: snapDir, isDirectory: true)
                        .appendingPathComponent("wk_snap_\(sec).png")
                    try? png.write(to: outURL)
                    self?.logDiag("[DIAG_IMG] saved \(outURL.path)")
                } else if let err = err {
                    self?.logDiag("[DIAG_IMG_ERR] \(err.localizedDescription)")
                }
            }
        }
    }
}
