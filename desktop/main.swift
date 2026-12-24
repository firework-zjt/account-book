import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var serverProcess: Process?
    private var retries = 0
    private let appURL = URL(string: "http://127.0.0.1:3210")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        buildWindow()
        startServer()
        loadPage()
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        serverProcess?.terminate()
    }

    private func buildMenu() {
        let mainMenu = NSMenu()

        let appItem = NSMenuItem()
        mainMenu.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(
            withTitle: "关于账号小本",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: ""
        )
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏账号小本", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "退出账号小本", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu

        let editItem = NSMenuItem()
        mainMenu.addItem(editItem)
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu

        NSApp.mainMenu = mainMenu
    }

    private func buildWindow() {
        let frame = NSRect(x: 0, y: 0, width: 1100, height: 780)
        window = NSWindow(
            contentRect: frame,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "账号小本"
        window.minSize = NSSize(width: 480, height: 480)
        window.setFrameAutosaveName("AccountBookMainWindow")
        window.center()

        let config = WKWebViewConfiguration()
        webView = WKWebView(frame: frame, configuration: config)
        webView.navigationDelegate = self
        webView.autoresizingMask = [.width, .height]
        window.contentView = webView
        window.makeKeyAndOrderFront(nil)
    }

    private func findNode() -> String? {
        let fm = FileManager.default
        if let resourceURL = Bundle.main.resourceURL {
            let bundled = resourceURL.appendingPathComponent("runtime/node").path
            if fm.isExecutableFile(atPath: bundled) {
                return bundled
            }
        }
        var candidates = [
            "/opt/homebrew/bin/node",
            "/usr/local/bin/node",
            "/usr/bin/node",
        ]
        let nvmDir = fm.homeDirectoryForCurrentUser.appendingPathComponent(".nvm/versions/node")
        if let versions = try? fm.contentsOfDirectory(atPath: nvmDir.path) {
            let sorted = versions.sorted { $0.compare($1, options: .numeric) == .orderedDescending }
            let nvmCandidates = sorted.map { nvmDir.appendingPathComponent("\($0)/bin/node").path }
            candidates = nvmCandidates + candidates
        }
        return candidates.first { fm.isExecutableFile(atPath: $0) }
    }

    private func startServer() {
        guard let node = findNode() else {
            showError("没有找到 Node.js", "请先安装 Node.js 18 或更高版本，然后再打开账号小本。")
            return
        }
        guard let resourceURL = Bundle.main.resourceURL else {
            showError("应用资源缺失", "请重新运行 desktop/build.sh 构建账号小本.app。")
            return
        }
        let appDir = resourceURL.appendingPathComponent("app")
        let serverScript = appDir.appendingPathComponent("server.js")
        guard FileManager.default.fileExists(atPath: serverScript.path) else {
            showError("应用资源缺失", "账号小本.app 内缺少服务文件，请重新运行 desktop/build.sh 构建。")
            return
        }
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        let dataDir = appSupport.appendingPathComponent("AccountBook/data", isDirectory: true)

        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = [serverScript.path]
        process.currentDirectoryURL = appDir
        var env = ProcessInfo.processInfo.environment
        env["NO_OPEN"] = "1"
        env["PORT"] = "3210"
        env["DATA_DIR"] = dataDir.path
        process.environment = env
        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = pipe

        do {
            try process.run()
            serverProcess = process
        } catch {
            showError("启动服务失败", error.localizedDescription)
        }
    }

    private func loadPage() {
        webView.load(URLRequest(url: appURL))
    }

    private func retryLoad() {
        retries += 1
        if retries > 50 {
            showError("无法连接本地服务", "账号小本的后台服务没有启动成功，请检查 Node.js 是否可用。")
            return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
            self?.loadPage()
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        retryLoad()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        retryLoad()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        retries = 0
    }

    private func showError(_ title: String, _ message: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "好")
        alert.runModal()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
