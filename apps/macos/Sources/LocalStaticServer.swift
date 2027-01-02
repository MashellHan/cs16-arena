import Foundation
import Network

final class LocalStaticServer {
    private let rootURL: URL
    private let queue = DispatchQueue(label: "com.cs16arena.httpserver", qos: .userInitiated, attributes: .concurrent)
    private var listener: NWListener?
    private let connectionsLock = NSLock()
    private var activeConnections: [ObjectIdentifier: NWConnection] = [:]
    private(set) var port: UInt16 = 0
    private static let streamChunkSize = 2 * 1024 * 1024 // 2 MB chunks for 251MB+ assets

    init(rootURL: URL) {
        self.rootURL = rootURL.standardizedFileURL
    }

    func start() throws -> UInt16 {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        let tcpOptions = NWProtocolTCP.Options()
        tcpOptions.noDelay = true
        params.defaultProtocolStack.transportProtocol = tcpOptions

        let endpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: .any)
        params.requiredLocalEndpoint = endpoint

        let listener = try NWListener(using: params)
        self.listener = listener

        let semaphore = DispatchSemaphore(value: 0)
        let signalLock = NSLock()
        var didSignal = false
        var startError: Error?
        var resolvedPort: UInt16 = 0

        let finishStart: (() -> Void) -> Void = { update in
            signalLock.lock()
            defer { signalLock.unlock() }
            guard !didSignal else { return }
            didSignal = true
            update()
            semaphore.signal()
        }

        listener.stateUpdateHandler = { state in
            switch state {
            case .ready:
                finishStart {
                    if let p = listener.port?.rawValue {
                        resolvedPort = p
                    }
                }
            case .failed(let error):
                finishStart {
                    startError = error
                }
            case .cancelled:
                finishStart {}
            default:
                break
            }
        }

        listener.newConnectionHandler = { [weak self] connection in
            self?.handleConnection(connection)
        }

        listener.start(queue: queue)
        let waitResult = semaphore.wait(timeout: .now() + 5.0)
        if waitResult == .timedOut {
            listener.cancel()
            self.listener = nil
            throw NSError(domain: "LocalStaticServer", code: 2, userInfo: [
                NSLocalizedDescriptionKey: "Timed out waiting for loopback HTTP server to bind"
            ])
        }

        if let error = startError {
            listener.cancel()
            self.listener = nil
            throw error
        }
        guard resolvedPort > 0 else {
            listener.cancel()
            self.listener = nil
            throw NSError(domain: "LocalStaticServer", code: 1, userInfo: [
                NSLocalizedDescriptionKey: "Failed to bind loopback HTTP server port"
            ])
        }
        self.port = resolvedPort
        return resolvedPort
    }

    func stop() {
        listener?.cancel()
        listener = nil
        port = 0

        connectionsLock.lock()
        let pending = Array(activeConnections.values)
        activeConnections.removeAll()
        connectionsLock.unlock()

        for conn in pending {
            conn.cancel()
        }
    }

    private func registerConnection(_ connection: NWConnection) {
        let key = ObjectIdentifier(connection)
        connectionsLock.lock()
        activeConnections[key] = connection
        connectionsLock.unlock()
    }

    private func unregisterConnection(_ connection: NWConnection) {
        let key = ObjectIdentifier(connection)
        connectionsLock.lock()
        activeConnections.removeValue(forKey: key)
        connectionsLock.unlock()
    }

    private func handleConnection(_ connection: NWConnection) {
        registerConnection(connection)
        connection.stateUpdateHandler = { [weak self, weak connection] state in
            guard let self = self, let connection = connection else { return }
            switch state {
            case .failed, .cancelled:
                self.unregisterConnection(connection)
            default:
                break
            }
        }
        connection.start(queue: queue)
        receiveRequest(on: connection, buffer: Data())
    }

    private func receiveRequest(on connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else {
                connection.cancel()
                return
            }
            if error != nil {
                connection.cancel()
                return
            }

            var accumulated = buffer
            if let data = data {
                accumulated.append(data)
            }

            if accumulated.count > 65536 {
                let isHead = String(data: accumulated.prefix(8), encoding: .utf8)?
                    .uppercased()
                    .hasPrefix("HEAD ") ?? false
                self.sendResponse(
                    status: "431 Request Header Fields Too Large",
                    contentType: "text/plain; charset=utf-8",
                    body: Data("Request Header Fields Too Large".utf8),
                    suppressBody: isHead,
                    on: connection
                )
                return
            }

            if let headerEnd = accumulated.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = accumulated.subdata(in: accumulated.startIndex..<headerEnd.lowerBound)
                self.processRequestHeader(headerData, on: connection)
                return
            }

            if isComplete {
                self.sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), on: connection)
                return
            }

            self.receiveRequest(on: connection, buffer: accumulated)
        }
    }

    private func processRequestHeader(_ headerData: Data, on connection: NWConnection) {
        guard let headerString = String(data: headerData, encoding: .utf8),
              let firstLine = headerString.components(separatedBy: "\r\n").first else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), on: connection)
            return
        }

        let parts = firstLine.split(separator: " ")
        guard parts.count >= 3, parts[2].uppercased().hasPrefix("HTTP/") else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), on: connection)
            return
        }

        let method = String(parts[0]).uppercased()
        guard method == "GET" || method == "HEAD" else {
            sendResponse(
                status: "405 Method Not Allowed",
                contentType: "text/plain; charset=utf-8",
                body: Data("Method Not Allowed".utf8),
                extraHeaders: ["Allow: GET, HEAD"],
                on: connection
            )
            return
        }

        let isHead = method == "HEAD"
        let rawTarget = String(parts[1])
        let pathOnly = rawTarget.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? "/"
        guard let decodedPath = pathOnly.removingPercentEncoding,
              !decodedPath.contains("\0"),
              !decodedPath.contains("\\") else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), suppressBody: isHead, on: connection)
            return
        }

        // Reject any explicit parent-directory traversal segment before path standardization or SPA fallback
        let pathSegments = decodedPath.split(separator: "/")
        if pathSegments.contains("..") {
            sendResponse(status: "403 Forbidden", contentType: "text/plain; charset=utf-8", body: Data("Forbidden".utf8), suppressBody: isHead, on: connection)
            return
        }

        // Parse optional single-range header (Range: bytes=start-end)
        let rangeHeader = Self.extractHeader(named: "range", from: headerString)

        var relativePath = decodedPath.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        let candidateURL = rootURL.appendingPathComponent(relativePath).standardizedFileURL
        let rootPrefix = rootURL.path.hasSuffix("/") ? rootURL.path : rootURL.path + "/"
        guard candidateURL.path == rootURL.path || candidateURL.path.hasPrefix(rootPrefix) else {
            sendResponse(status: "403 Forbidden", contentType: "text/plain; charset=utf-8", body: Data("Forbidden".utf8), suppressBody: isHead, on: connection)
            return
        }

        var isDir: ObjCBool = false
        var targetURL = candidateURL
        if FileManager.default.fileExists(atPath: targetURL.path, isDirectory: &isDir) {
            if isDir.boolValue {
                targetURL = targetURL.appendingPathComponent("index.html")
            }
        } else if !relativePath.contains(".") {
            // SPA fallback for extensionless paths
            targetURL = rootURL.appendingPathComponent("index.html")
        }

        // Resolve symlinks to guarantee target remains inside rootURL
        let resolvedRoot = rootURL.resolvingSymlinksInPath().path
        let resolvedRootPrefix = resolvedRoot.hasSuffix("/") ? resolvedRoot : resolvedRoot + "/"
        let resolvedTarget = targetURL.resolvingSymlinksInPath().path
        guard resolvedTarget == resolvedRoot || resolvedTarget.hasPrefix(resolvedRootPrefix) else {
            sendResponse(status: "403 Forbidden", contentType: "text/plain; charset=utf-8", body: Data("Forbidden".utf8), suppressBody: isHead, on: connection)
            return
        }

        guard FileManager.default.fileExists(atPath: targetURL.path, isDirectory: &isDir), !isDir.boolValue,
              let attrs = try? FileManager.default.attributesOfItem(atPath: targetURL.path),
              let fileSizeNum = attrs[.size] as? NSNumber else {
            if relativePath == "favicon.ico" {
                sendResponse(status: "204 No Content", contentType: "image/x-icon", body: Data(), contentLengthOverride: 0, on: connection)
                return
            }
            sendResponse(status: "404 Not Found", contentType: "text/plain; charset=utf-8", body: Data("Not Found".utf8), suppressBody: isHead, on: connection)
            return
        }

        let fileSize = fileSizeNum.uint64Value
        let mime = Self.mimeType(forExtension: targetURL.pathExtension.lowercased())

        var byteRange: (start: UInt64, end: UInt64)? = nil
        if let rawRange = rangeHeader {
            if fileSize > 0, let parsed = Self.parseByteRange(rawRange, fileSize: fileSize) {
                byteRange = parsed
            } else {
                sendResponse(
                    status: "416 Range Not Satisfiable",
                    contentType: "text/plain; charset=utf-8",
                    body: Data("Range Not Satisfiable".utf8),
                    extraHeaders: ["Content-Range: bytes */\(fileSize)"],
                    suppressBody: isHead,
                    on: connection
                )
                return
            }
        }

        let responseStatus = byteRange != nil ? "206 Partial Content" : "200 OK"
        let startOffset = byteRange?.start ?? 0
        let remainingBytes: UInt64 = byteRange != nil ? (byteRange!.end - byteRange!.start + 1) : fileSize
        let extraHeaders = byteRange != nil ? ["Content-Range: bytes \(byteRange!.start)-\(byteRange!.end)/\(fileSize)"] : []

        if isHead || remainingBytes == 0 {
            sendResponse(
                status: responseStatus,
                contentType: mime,
                body: Data(),
                contentLengthOverride: remainingBytes,
                extraHeaders: extraHeaders,
                suppressBody: true,
                on: connection
            )
            return
        }

        guard let fileHandle = try? FileHandle(forReadingFrom: targetURL) else {
            sendResponse(status: "500 Internal Server Error", contentType: "text/plain; charset=utf-8", body: Data("Read Error".utf8), suppressBody: isHead, on: connection)
            return
        }

        if startOffset > 0 {
            do {
                try fileHandle.seek(toOffset: startOffset)
            } catch {
                try? fileHandle.close()
                sendResponse(status: "500 Internal Server Error", contentType: "text/plain; charset=utf-8", body: Data("Seek Error".utf8), suppressBody: isHead, on: connection)
                return
            }
        }

        let headerDataOut = buildHeaderData(
            status: responseStatus,
            contentType: mime,
            contentLength: remainingBytes,
            extraHeaders: extraHeaders
        )
        connection.send(content: headerDataOut, completion: .contentProcessed { [weak self] error in
            guard let self = self, error == nil else {
                try? fileHandle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(from: fileHandle, remaining: remainingBytes, on: connection)
        })
    }

    private func streamNextChunk(from fileHandle: FileHandle, remaining: UInt64, on connection: NWConnection) {
        if remaining == 0 {
            try? fileHandle.close()
            connection.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
                connection.cancel()
            })
            return
        }
        let readLen = Int(min(UInt64(Self.streamChunkSize), remaining))
        let chunk: Data
        do {
            let readData = try autoreleasepool {
                try fileHandle.read(upToCount: readLen)
            }
            chunk = readData ?? Data()
        } catch {
            try? fileHandle.close()
            connection.cancel()
            return
        }
        if chunk.isEmpty {
            try? fileHandle.close()
            connection.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
                connection.cancel()
            })
            return
        }

        let nextRemaining = remaining > UInt64(chunk.count) ? remaining - UInt64(chunk.count) : 0
        connection.send(content: chunk, completion: .contentProcessed { [weak self] error in
            guard let self = self, error == nil else {
                try? fileHandle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(from: fileHandle, remaining: nextRemaining, on: connection)
        })
    }

    private func buildHeaderData(
        status: String,
        contentType: String,
        contentLength: UInt64,
        extraHeaders: [String] = []
    ) -> Data {
        var lines = [
            "HTTP/1.1 \(status)",
            "Content-Type: \(contentType)",
            "Content-Length: \(contentLength)",
            "Accept-Ranges: bytes",
            "Cache-Control: no-cache",
            "Cross-Origin-Opener-Policy: same-origin",
            "Cross-Origin-Embedder-Policy: credentialless",
        ]
        lines.append(contentsOf: extraHeaders)
        lines.append(contentsOf: ["Connection: close", "", ""])
        return Data(lines.joined(separator: "\r\n").utf8)
    }

    private func sendResponse(
        status: String,
        contentType: String,
        body: Data,
        contentLengthOverride: UInt64? = nil,
        extraHeaders: [String] = [],
        suppressBody: Bool = false,
        on connection: NWConnection
    ) {
        let length = contentLengthOverride ?? UInt64(body.count)
        var packet = buildHeaderData(
            status: status,
            contentType: contentType,
            contentLength: length,
            extraHeaders: extraHeaders
        )
        if !suppressBody && !body.isEmpty {
            packet.append(body)
        }

        connection.send(content: packet, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private static func extractHeader(named target: String, from headerString: String) -> String? {
        let lowerTarget = target.lowercased()
        for line in headerString.components(separatedBy: "\r\n").dropFirst() {
            guard let colon = line.firstIndex(of: ":") else { continue }
            let name = line[..<colon].trimmingCharacters(in: .whitespaces).lowercased()
            if name == lowerTarget {
                return line[line.index(after: colon)...].trimmingCharacters(in: .whitespaces)
            }
        }
        return nil
    }

    private static func parseByteRange(_ header: String, fileSize: UInt64) -> (start: UInt64, end: UInt64)? {
        guard fileSize > 0 else { return nil }
        let trimmed = header.trimmingCharacters(in: .whitespaces)
        guard trimmed.lowercased().hasPrefix("bytes=") else { return nil }
        let spec = String(trimmed.dropFirst(6)).split(separator: ",").first.map(String.init) ?? ""
        let parts = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard parts.count == 2 else { return nil }

        let startStr = parts[0].trimmingCharacters(in: .whitespaces)
        let endStr = parts[1].trimmingCharacters(in: .whitespaces)

        if startStr.isEmpty {
            guard let suffix = UInt64(endStr), suffix > 0 else { return nil }
            let length = min(suffix, fileSize)
            return (fileSize - length, fileSize - 1)
        }

        guard let start = UInt64(startStr), start < fileSize else { return nil }
        if endStr.isEmpty {
            return (start, fileSize - 1)
        }
        guard let rawEnd = UInt64(endStr), rawEnd >= start else { return nil }
        return (start, min(rawEnd, fileSize - 1))
    }

    static func mimeType(forExtension ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "application/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "wasm": return "application/wasm"
        case "zip": return "application/zip"
        case "pk3": return "application/octet-stream"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "wav": return "audio/wav"
        case "mp3": return "audio/mpeg"
        case "ogg": return "audio/ogg"
        default: return "application/octet-stream"
        }
    }
}
