// Coque native de Helium : lance le serveur Node embarqué sur un port libre de 127.0.0.1,
// puis affiche l'UI web dans une fenêtre WKWebView. Le serveur s'arrête avec l'app.
import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
  private var window: NSWindow!
  private var webView: WKWebView!
  private var server: Process?
  private var port: UInt16 = 0
  private var quitting = false

  func applicationDidFinishLaunching(_ notification: Notification) {
    buildMenu()
    let config = WKWebViewConfiguration()
    webView = WKWebView(frame: .zero, configuration: config)
    webView.navigationDelegate = self
    webView.uiDelegate = self

    window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 900, height: 700),
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered, defer: false)
    window.title = "Helium"
    window.contentView = webView
    window.setFrameAutosaveName("HeliumMain")
    window.center()
    window.makeKeyAndOrderFront(nil)

    do {
      port = try freePort()
      try startServer()
      waitForServer(attempts: 100)
    } catch {
      fail("Impossible de démarrer le moteur : \(error.localizedDescription)")
    }
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

  func applicationWillTerminate(_ notification: Notification) {
    quitting = true
    server?.terminate()
    server?.waitUntilExit()
  }

  // MARK: Serveur

  private func startServer() throws {
    let bundle = Bundle.main
    let macos = bundle.executableURL!.deletingLastPathComponent()
    let resources = bundle.resourceURL!
    let app = resources.appendingPathComponent("app")
    let gsShare = resources.appendingPathComponent("ghostscript")

    let p = Process()
    p.executableURL = macos.appendingPathComponent("node")
    p.arguments = [app.appendingPathComponent("server/index.ts").path, "--prod"]
    p.currentDirectoryURL = app
    var env = ProcessInfo.processInfo.environment
    env["PORT"] = String(port)
    // gs et ffmpeg embarqués à côté de l'exécutable : trouvés en priorité par execFile.
    env["PATH"] = macos.path + ":/usr/bin:/bin"
    env["GS_LIB"] = ["Resource/Init", "lib", "Resource/Font", "fonts"]
      .map { gsShare.appendingPathComponent($0).path }.joined(separator: ":")
    p.environment = env
    p.terminationHandler = { [weak self] proc in
      DispatchQueue.main.async {
        guard let self, !self.quitting else { return }
        self.fail("Le moteur s'est arrêté (code \(proc.terminationStatus)).")
      }
    }
    try p.run()
    server = p
  }

  private func waitForServer(attempts: Int) {
    let url = URL(string: "http://127.0.0.1:\(port)/")!
    var req = URLRequest(url: url)
    req.timeoutInterval = 1
    URLSession.shared.dataTask(with: req) { [weak self] _, response, _ in
      DispatchQueue.main.async {
        guard let self else { return }
        if (response as? HTTPURLResponse)?.statusCode == 200 {
          self.webView.load(URLRequest(url: url))
        } else if attempts > 0, self.server?.isRunning == true {
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.waitForServer(attempts: attempts - 1) }
        } else {
          self.fail("Le moteur ne répond pas.")
        }
      }
    }.resume()
  }

  private func freePort() throws -> UInt16 {
    let fd = socket(AF_INET, SOCK_STREAM, 0)
    guard fd >= 0 else { throw POSIXError(.EIO) }
    defer { close(fd) }
    var addr = sockaddr_in()
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_addr.s_addr = inet_addr("127.0.0.1")
    addr.sin_port = 0
    var len = socklen_t(MemoryLayout<sockaddr_in>.size)
    let ok = withUnsafeMutablePointer(to: &addr) {
      $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
        Darwin.bind(fd, $0, len) == 0 && getsockname(fd, $0, &len) == 0
      }
    }
    guard ok else { throw POSIXError(.EADDRINUSE) }
    return UInt16(bigEndian: addr.sin_port)
  }

  private func fail(_ message: String) {
    quitting = true
    let alert = NSAlert()
    alert.messageText = "Helium"
    alert.informativeText = message
    alert.alertStyle = .critical
    alert.runModal()
    NSApp.terminate(nil)
  }

  // MARK: Sélection de fichiers (<input type="file">)

  func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection
    panel.canChooseDirectories = false
    panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
  }

  // MARK: Téléchargements (liens <a download> vers des blobs)

  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
    if let url = navigationAction.request.url, url.host != "127.0.0.1", url.scheme == "http" || url.scheme == "https" {
      NSWorkspace.shared.open(url)
      decisionHandler(.cancel)
      return
    }
    decisionHandler(.allow)
  }

  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = self
  }

  func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
    download.delegate = self
  }

  /// Comme un navigateur : enregistre dans Téléchargements, sans écraser un fichier existant.
  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
    let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
    let base = (suggestedFilename as NSString).deletingPathExtension
    let ext = (suggestedFilename as NSString).pathExtension
    var target = dir.appendingPathComponent(suggestedFilename)
    var n = 2
    while FileManager.default.fileExists(atPath: target.path) {
      target = dir.appendingPathComponent(ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)")
      n += 1
    }
    completionHandler(target)
  }

  func downloadDidFinish(_ download: WKDownload) {}

  func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
    let alert = NSAlert(error: error)
    alert.beginSheetModal(for: window)
  }

  // MARK: Menu

  private func buildMenu() {
    let main = NSMenu()
    let appItem = NSMenuItem()
    main.addItem(appItem)
    let appMenu = NSMenu()
    appMenu.addItem(withTitle: "Masquer Helium", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
    appMenu.addItem(.separator())
    appMenu.addItem(withTitle: "Quitter Helium", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    appItem.submenu = appMenu

    let editItem = NSMenuItem()
    main.addItem(editItem)
    let edit = NSMenu(title: "Édition")
    edit.addItem(withTitle: "Couper", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    edit.addItem(withTitle: "Copier", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    edit.addItem(withTitle: "Coller", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    edit.addItem(withTitle: "Tout sélectionner", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editItem.submenu = edit

    let winItem = NSMenuItem()
    main.addItem(winItem)
    let win = NSMenu(title: "Fenêtre")
    win.addItem(withTitle: "Réduire", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
    win.addItem(withTitle: "Fermer", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
    winItem.submenu = win
    NSApp.mainMenu = main
    NSApp.windowsMenu = win
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
