import Foundation
import Network

final class LocalStaticServer {
    private let rootURL: URL
    private let queue = DispatchQueue(label: "com.cs16arena.httpserver", qos: .userInitiated, attributes: .concurrent)
    private var listener: NWListener?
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
        var startError: Error?
        var resolvedPort: UInt16 = 0

        listener.stateUpdateHandler = { state in
            switch state {
            case .ready:
                if let p = listener.port?.rawValue {
                    resolvedPort = p
                }
                semaphore.signal()
            case .failed(let error):
                startError = error
                semaphore.signal()
            case .cancelled:
                semaphore.signal()
            default:
                break
            }
        }

        listener.newConnectionHandler = { [weak self] connection in
            self?.handleConnection(connection)
        }

        listener.start(queue: queue)
        _ = semaphore.wait(timeout: .now() + 5.0)

        if let error = startError {
            throw error
        }
        guard resolvedPort > 0 else {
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
    }

    private func handleConnection(_ connection: NWConnection) {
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

            if let headerEnd = accumulated.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = accumulated.subdata(in: accumulated.startIndex..<headerEnd.lowerBound)
                self.processRequestHeader(headerData, on: connection)
                return
            }

            if isComplete || accumulated.count > 65536 {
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
        guard parts.count >= 2 else {
            sendResponse(status: "400 Bad Request", contentType: "text/plain; charset=utf-8", body: Data("Bad Request".utf8), on: connection)
            return
        }

        let method = String(parts[0]).uppercased()
        guard method == "GET" || method == "HEAD" else {
            sendResponse(status: "405 Method Not Allowed", contentType: "text/plain; charset=utf-8", body: Data("Method Not Allowed".utf8), on: connection)
            return
        }

        let rawTarget = String(parts[1])
        let pathOnly = rawTarget.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false).first.map(String.init) ?? "/"
        let decodedPath = pathOnly.removingPercentEncoding ?? pathOnly

        var relativePath = decodedPath.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        if relativePath.isEmpty {
            relativePath = "index.html"
        }

        let candidateURL = rootURL.appendingPathComponent(relativePath).standardizedFileURL
        let rootPrefix = rootURL.path.hasSuffix("/") ? rootURL.path : rootURL.path + "/"
        guard candidateURL.path == rootURL.path || candidateURL.path.hasPrefix(rootPrefix) else {
            sendResponse(status: "403 Forbidden", contentType: "text/plain; charset=utf-8", body: Data("Forbidden".utf8), on: connection)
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

        guard FileManager.default.fileExists(atPath: targetURL.path, isDirectory: &isDir), !isDir.boolValue,
              let attrs = try? FileManager.default.attributesOfItem(atPath: targetURL.path),
              let fileSizeNum = attrs[.size] as? NSNumber else {
            if relativePath == "favicon.ico" {
                sendResponse(status: "204 No Content", contentType: "image/x-icon", body: Data(), contentLengthOverride: 0, on: connection)
                return
            }
            sendResponse(status: "404 Not Found", contentType: "text/plain; charset=utf-8", body: Data("Not Found".utf8), on: connection)
            return
        }

        let fileSize = fileSizeNum.uint64Value
        let mime = Self.mimeType(forExtension: targetURL.pathExtension.lowercased())

        if method == "HEAD" || fileSize == 0 {
            sendResponse(
                status: "200 OK",
                contentType: mime,
                body: Data(),
                contentLengthOverride: Int(fileSize),
                on: connection
            )
            return
        }

        guard let fileHandle = try? FileHandle(forReadingFrom: targetURL) else {
            sendResponse(status: "500 Internal Server Error", contentType: "text/plain; charset=utf-8", body: Data("Read Error".utf8), on: connection)
            return
        }

        let headerDataOut = buildHeaderData(status: "200 OK", contentType: mime, contentLength: fileSize)
        connection.send(content: headerDataOut, completion: .contentProcessed { [weak self] error in
            guard let self = self, error == nil else {
                try? fileHandle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(from: fileHandle, on: connection)
        })
    }

    private func streamNextChunk(from fileHandle: FileHandle, on connection: NWConnection) {
        let chunk: Data = autoreleasepool {
            fileHandle.readData(ofLength: Self.streamChunkSize)
        }
        if chunk.isEmpty {
            try? fileHandle.close()
            connection.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
                connection.cancel()
            })
            return
        }

        connection.send(content: chunk, completion: .contentProcessed { [weak self] error in
            guard let self = self, error == nil else {
                try? fileHandle.close()
                connection.cancel()
                return
            }
            self.streamNextChunk(from: fileHandle, on: connection)
        })
    }

    private func buildHeaderData(status: String, contentType: String, contentLength: UInt64) -> Data {
        let header = [
            "HTTP/1.1 \(status)",
            "Content-Type: \(contentType)",
            "Content-Length: \(contentLength)",
            "Cache-Control: no-cache",
            "Cross-Origin-Opener-Policy: same-origin",
            "Cross-Origin-Embedder-Policy: credentialless",
            "Connection: close",
            "",
            ""
        ].joined(separator: "\r\n")
        return Data(header.utf8)
    }

    private func sendResponse(
        status: String,
        contentType: String,
        body: Data,
        contentLengthOverride: Int? = nil,
        on connection: NWConnection
    ) {
        let length = UInt64(contentLengthOverride ?? body.count)
        var packet = buildHeaderData(status: status, contentType: contentType, contentLength: length)
        if !body.isEmpty {
            packet.append(body)
        }

        connection.send(content: packet, completion: .contentProcessed { _ in
            connection.cancel()
        })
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
