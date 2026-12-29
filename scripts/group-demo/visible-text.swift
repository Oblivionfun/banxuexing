import AppKit
import ApplicationServices

// 一次只读一个指定群的已加载消息。无截图、输入模拟、翻页和权限弹窗。
private enum Failure: Int32, Error {
    case options = 2, permission, client, window, noText, unavailable
}

// 只输出检查阶段和计数。不要把窗口名、成员或消息带入运行日志。
private func trace(_ status: String) {
    if ProcessInfo.processInfo.environment["BXX_AX_DIAGNOSTIC"] == "1" {
        FileHandle.standardError.write(Data((status + "\n").utf8))
    }
}

private struct Line: Encodable {
    let text: String
    let score = 1.0
    let box: [Int]
}

private struct Page: Encodable {
    let source = "ax"
    let crop: [Int]
    var lines: [Line]
}

private func matches(_ title: String, room: String) -> Bool {
    let title = title.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !room.isEmpty, title.hasPrefix(room) else { return false }
    let tail = title.dropFirst(room.count).trimmingCharacters(in: .whitespaces)
    return tail.isEmpty || tail.range(of: #"^(?:\([0-9]{1,5}\)|（[0-9]{1,5}）)$"#, options: .regularExpression) != nil
}

private func clients() -> [NSRunningApplication] {
    NSRunningApplication.runningApplications(withBundleIdentifier: "com.tencent.WeWorkMac")
        .filter { !$0.isTerminated }
}

private func attribute(_ element: AXUIElement, _ key: String) throws -> CFTypeRef? {
    var value: CFTypeRef?
    switch AXUIElementCopyAttributeValue(element, key as CFString, &value) {
    case .success: return value
    case .attributeUnsupported, .noValue: return nil
    case .apiDisabled: throw Failure.permission
    default: throw Failure.unavailable
    }
}

private func frame(_ element: AXUIElement) throws -> CGRect? {
    var p = CGPoint.zero
    var s = CGSize.zero
    guard let position = try attribute(element, kAXPositionAttribute),
          let size = try attribute(element, kAXSizeAttribute),
          CFGetTypeID(position) == AXValueGetTypeID(), CFGetTypeID(size) == AXValueGetTypeID(),
          AXValueGetValue(position as! AXValue, .cgPoint, &p),
          AXValueGetValue(size as! AXValue, .cgSize, &s),
          p.x.isFinite, p.y.isFinite, s.width.isFinite, s.height.isFinite,
          s.width > 0, s.height > 0 else { return nil }
    return CGRect(origin: p, size: s)
}

// 只用窗口的进程号和几何信息判断可见性，不用其他应用的窗口标题。
private func onScreen(pid: pid_t, bounds: CGRect) -> Bool {
    guard let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                                   kCGNullWindowID) as? [[String: Any]] else { return false }
    for item in windows {
        guard let owner = item[kCGWindowOwnerPID as String] as? pid_t, owner == pid,
              let rect = item[kCGWindowBounds as String] as? NSDictionary,
              let box = CGRect(dictionaryRepresentation: rect),
              abs(box.minX - bounds.minX) <= 2, abs(box.minY - bounds.minY) <= 2,
              abs(box.width - bounds.width) <= 2, abs(box.height - bounds.height) <= 2,
              (item[kCGWindowAlpha as String] as? Double ?? 0) > 0 else { continue }
        return true
    }
    return false
}

private struct Chat {
    let header: AXUIElement
    let table: AXUIElement
}

private struct Selection {
    let window: AXUIElement
    let bounds: CGRect
    let chat: Chat?
}

private struct Message: Encodable {
    let time: String?
    let name: String?
    let body: String?
    var skipped: Bool? = nil
}

private struct Messages: Encodable {
    let source = "wecom_rows"
    let group: String
    var rows: [Message] = []
}

private func settable(_ element: AXUIElement) -> Bool? {
    var writable = DarwinBoolean(false)
    guard AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &writable) == .success
    else { return nil }
    return writable.boolValue
}

private func string(_ element: AXUIElement, _ key: String) throws -> String {
    (try attribute(element, key) as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
}

private func buttonName(_ button: AXUIElement) throws -> String {
    for key in [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute, kAXHelpAttribute] {
        let label = try string(button, key)
        if !label.isEmpty { return label }
    }
    return ""
}

// 不同客户端的 AXChildren 可能保留额外的布局容器。只展开布局节点。
// 看到滚动区、表格、会话列表和输入框时停止，只有确认群名后才进入消息表。
private let layoutRoles: Set<String> = [
    kAXGroupRole, kAXLayoutAreaRole, kAXLayoutItemRole, kAXUnknownRole, "AXPane", "AXContainer"
]

private struct Parts {
    typealias Item = (String, AXUIElement)
    let items: [Item]

    init(_ element: AXUIElement, split: Bool = false, order: String = kAXChildrenAttribute) throws {
        var result: [Item] = []
        var remaining = split ? 512 : 128
        func expand(_ parent: AXUIElement, depth: Int) throws {
            guard depth <= 16 else { throw Failure.unavailable }
            let keys = order == kAXChildrenAttribute ? [order] : [order, kAXChildrenAttribute]
            var nodes: [AXUIElement] = []
            for key in keys {
                guard let children = try attribute(parent, key) as? [AXUIElement], !children.isEmpty else { continue }
                nodes = children
                break
            }
            remaining -= nodes.count
            guard remaining >= 0 else { throw Failure.unavailable }
            for node in nodes {
                let role = try string(node, kAXRoleAttribute)
                if layoutRoles.contains(role) || (split && role == kAXSplitGroupRole) {
                    try expand(node, depth: depth + 1)
                } else {
                    result.append((role, node))
                }
            }
        }
        try expand(element, depth: 0)
        items = result
    }

    func all(_ role: String) -> [AXUIElement] {
        items.compactMap { $0.0 == role ? $0.1 : nil }
    }
}

// 主窗口、独立窗口都先验证两个群操作和中间唯一的标题，再定位输入框上方的历史区。
// 读取器不自动滚动、点击或切换会话，遇到歧义放弃本轮。
private func mainChat(_ window: AXUIElement, room: String) throws -> Chat? {
    for order in [kAXChildrenAttribute, "AXChildrenInNavigationOrder", kAXVisibleChildrenAttribute] {
        let header = try Parts(window, split: true, order: order)
        var add: [Int] = [], info: [Int] = []
        for (index, item) in header.items.enumerated() where item.0 == kAXButtonRole {
            let names = try [kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute, kAXHelpAttribute]
                .map { try string(item.1, $0) }
            if names.contains("添加群成员") { add.append(index) }
            if names.contains("聊天信息") { info.append(index) }
        }
        trace("controls order=\(order) add=\(add.count) info=\(info.count) fields=\(header.all(kAXTextFieldRole).count) nodes=\(header.items.count)")
        let roles = [kAXButtonRole: "B", kAXTextFieldRole: "F", kAXScrollAreaRole: "S", kAXSplitterRole: "|"]
        trace("layout=\(header.items.prefix(96).map { roles[$0.0] ?? "." }.joined())")
        guard add.count <= 1, info.count <= 1 else { throw Failure.window }
        guard let start = add.first, let end = info.first, start < end else { continue }
        let fields = header.items[(start + 1)..<end].filter { $0.0 == kAXTextFieldRole }
        guard fields.count == 1, let title = fields.first?.1 else { continue }
        guard try string(title, kAXValueAttribute) == room else { return nil }
        trace("room-ok")
        // 右侧可能还有群成员表，只允许第一个滚动区，后面必须紧接分隔条和输入区。
        let panes = header.items[(end + 1)...].filter { $0.0 == kAXScrollAreaRole || $0.0 == kAXSplitterRole }
        trace("panes=\(panes.map { $0.0 == kAXScrollAreaRole ? "S" : "|" }.joined())")
        guard panes.prefix(3).map({ $0.0 }) == [kAXScrollAreaRole, kAXSplitterRole, kAXScrollAreaRole],
              let history = panes.first?.1 else { continue }
        let tables = try Parts(history, order: order).all(kAXTableRole)
        trace("tables=\(tables.count)")
        guard tables.count == 1, let table = tables.first else { continue }
        return Chat(header: title, table: table)
    }
    return nil
}

private func selectedWindow(_ app: NSRunningApplication, room: String) throws -> Selection {
    guard AXIsProcessTrusted() else { throw Failure.permission }
    guard clients().count == 1, !app.isTerminated, !app.isHidden else { throw Failure.window }
    let root = AXUIElementCreateApplication(app.processIdentifier)
    guard let windows = try attribute(root, kAXWindowsAttribute) as? [AXUIElement],
          windows.count <= 64 else { throw Failure.window }
    var candidates: [(AXUIElement, Chat?)] = []
    for window in windows {
        let title = try string(window, kAXTitleAttribute)
        trace("main=\(title == "企业微信") empty=\(title.isEmpty)")
        if title == "企业微信" || title.isEmpty || title == "WeCom" {
            if let chat = try mainChat(window, room: room) { candidates.append((window, chat)) }
        } else if matches(title, room: room) {
            candidates.append((window, nil))
        }
    }
    trace("windows=\(windows.count) candidates=\(candidates.count)")
    guard candidates.count == 1, let (window, chat) = candidates.first,
          try attribute(window, kAXRoleAttribute) as? String == kAXWindowRole,
          try attribute(window, kAXMinimizedAttribute) as? Bool != true,
          let bounds = try frame(window), (320...16384).contains(bounds.width),
          (240...16384).contains(bounds.height) else { throw Failure.window }
    trace("bounds-ok")
    guard onScreen(pid: app.processIdentifier, bounds: bounds) else { throw Failure.window }
    trace("visible")
    return Selection(window: window, bounds: bounds, chat: chat)
}

// 在 AX 端就限制读取范围，不先取整张表再截断。
private func recentRows(_ table: AXUIElement) throws -> [AXUIElement] {
    let key = kAXRowsAttribute as CFString
    var total = 0
    var values: CFArray?
    guard AXUIElementGetAttributeValueCount(table, key, &total) == .success,
          total > 0 else { throw Failure.noText }
    let count = min(200, total)
    guard AXUIElementCopyAttributeValues(table, key, total - count, count, &values) == .success,
          let rows = values as? [AXUIElement], rows.count == count else { throw Failure.unavailable }
    return rows
}

private func speaker(_ label: String, is teacher: String) -> Bool {
    if label == teacher { return true }
    guard label.hasSuffix("@微信") || label.hasSuffix("＠微信") else { return false }
    return label.dropLast(3).trimmingCharacters(in: .whitespaces) == teacher
}

private func timeLabel(_ text: String) -> Bool {
    guard !text.isEmpty, text.utf8.count <= 80 else { return false }
    let date = #"(?:今天|昨天|前天|刚刚|(?:星期|周)[一二三四五六日天]|(?:\d{4}[年/-])?\d{1,2}[月/-]\d{1,2}日?)"#
    let time = #"(?:(?:上午|下午)?\s*\d{1,2}\s*[:：]\s*\d{2})"#
    return text.range(of: "^" + date + "?\\s*" + time + "?$", options: .regularExpression) != nil
}

private func messages(_ chat: Chat, room: String, teacher: String) throws -> Messages {
    let rows = try recentRows(chat.table)
    trace("rows=\(rows.count)")
    var result = Messages(group: room)
    var bytes = 0
    var readable = false
    var cellsFound = 0, pairs = 0, senders = 0
    for row in rows {
        guard try string(row, kAXRoleAttribute) == kAXRowRole else { throw Failure.window }
        let cells = try Parts(row).all(kAXCellRole)
        guard cells.count == 1, let cell = cells.first else { continue }
        cellsFound += 1
        let parts = try Parts(cell)
        let stamps = try parts.all(kAXStaticTextRole).map { try string($0, kAXValueAttribute) }.filter(timeLabel)
        guard stamps.count <= 1 else { throw Failure.unavailable }
        bytes += stamps.first?.utf8.count ?? 0
        guard bytes <= 128_000 else { throw Failure.unavailable }
        let buttons = parts.all(kAXButtonRole)
        let areas = parts.all(kAXTextAreaRole)
        if buttons.count == 1 && areas.count == 1 { pairs += 1 }
        // 先匹配唯一的发言人，只有对应的不可编辑正文才取值。
        if buttons.count == 1, let author = buttons.first,
           areas.count == 1, let area = areas.first, settable(area) == false {
            readable = true
            let name = try buttonName(author)
            let target = speaker(name, is: teacher)
            if target { senders += 1 }
            if target, try string(chat.header, kAXValueAttribute) != room { throw Failure.window }
            if target,
               let body = try attribute(area, kAXValueAttribute) as? String,
               body.utf16.count <= 8000, !body.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                guard try buttonName(author) == name, settable(area) == false,
                      try string(chat.header, kAXValueAttribute) == room else { throw Failure.window }
                bytes += body.utf8.count + teacher.utf8.count
                guard bytes <= 128_000 else { throw Failure.unavailable }
                result.rows.append(Message(time: stamps.first, name: teacher, body: body))
                continue
            }
        }
        // 被筛掉的消息要截断时间继承。只传占位符，不输出其他人的信息。
        if !areas.isEmpty || !buttons.isEmpty {
            result.rows.append(Message(time: stamps.first, name: nil, body: nil, skipped: true))
        } else if let stamp = stamps.first {
            result.rows.append(Message(time: stamp, name: nil, body: nil))
        }
    }
    trace("cells=\(cellsFound) pairs=\(pairs) senders=\(senders)")
    trace("readable=\(readable) selected=\(result.rows.filter { $0.body != nil }.count)")
    guard readable else { throw Failure.noText }
    let after = try recentRows(chat.table)
    guard rows.count == after.count, zip(rows, after).allSatisfy({ CFEqual($0, $1) }) else { throw Failure.window }
    return result
}

private let containers: Set<String> = [
    kAXGroupRole, kAXScrollAreaRole, kAXSplitGroupRole, kAXListRole,
    kAXTableRole, kAXRowRole, kAXCellRole, kAXOutlineRole, kAXLayoutAreaRole,
]

private func read(_ window: AXUIElement, bounds: CGRect, room: String) throws -> Page {
    let width = Int(bounds.width), height = Int(bounds.height)
    var page = Page(crop: [0, 0, width, height],
                    lines: [Line(text: room, box: [0, 0, width, 20])])
    var remaining = 1200
    var bytes = 0
    // AX 坐标原点在主屏左上角，不能直接套用 NSScreen 的左下角原点。
    var displays = [CGDirectDisplayID](repeating: 0, count: 32)
    var count: UInt32 = 0
    guard CGGetActiveDisplayList(UInt32(displays.count), &displays, &count) == .success else {
        throw Failure.unavailable
    }
    let screens = displays.prefix(Int(count)).map { CGDisplayBounds($0) }

    func visit(_ element: AXUIElement, clip: CGRect, depth: Int) throws {
        remaining -= 1
        guard remaining >= 0, depth <= 32 else { throw Failure.unavailable }
        guard let role = try attribute(element, kAXRoleAttribute) as? String else { return }
        if role == kAXStaticTextRole {
            guard let rect = try frame(element), clip.contains(rect),
                  screens.contains(where: { $0.contains(rect) }),
                  rect.minY >= bounds.minY + 20, rect.maxY <= bounds.minY + bounds.height * 0.86,
                  let parent = try attribute(element, kAXWindowAttribute), CFEqual(parent, window),
                  let raw = try attribute(element, kAXValueAttribute) as? String else { return }
            let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            let box = rect.offsetBy(dx: -bounds.minX, dy: -bounds.minY).integral
            if text.isEmpty || (box.minY < bounds.height * 0.11 && matches(text, room: room)) { return }
            bytes += text.utf8.count
            guard bytes <= 128_000, page.lines.count < 300 else { throw Failure.unavailable }
            page.lines.append(Line(text: text,
                box: [Int(box.minX), Int(box.minY), Int(box.maxX), Int(box.maxY)]))
            return
        }
        // 不深入可编辑区域、工具栏、弹窗、按钮或其他窗口。
        guard depth == 0 || containers.contains(role) else { return }
        var visible = clip
        if let rect = try frame(element) {
            visible = visible.intersection(rect)
            if visible.isEmpty { return }
        } else if role == kAXScrollAreaRole { return }
        let keys = role == kAXTableRole || role == kAXOutlineRole
            ? [kAXVisibleRowsAttribute, kAXVisibleChildrenAttribute, kAXChildrenAttribute]
            : [kAXVisibleChildrenAttribute, kAXChildrenAttribute]
        for key in keys {
            guard let children = try attribute(element, key) as? [AXUIElement] else { continue }
            guard children.count <= remaining else { throw Failure.unavailable }
            for child in children { try visit(child, clip: visible, depth: depth + 1) }
            break
        }
    }

    try visit(window, clip: bounds, depth: 0)
    guard page.lines.dropFirst().contains(where: { $0.box[1] >= height / 9 }) else { throw Failure.noText }
    return page
}

private func run() throws -> Data {
    let apps = clients()
    let encoder = JSONEncoder()
    if CommandLine.arguments.dropFirst() == ["--check"] {
        return try encoder.encode(["running": !apps.isEmpty, "trusted": AXIsProcessTrusted()])
    }
    let room = ProcessInfo.processInfo.environment["BXX_OCR_ROOM"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    guard CommandLine.arguments.count == 1, !room.isEmpty, room.count <= 128,
          room.rangeOfCharacter(from: .controlCharacters) == nil else { throw Failure.options }
    guard AXIsProcessTrusted() else { throw Failure.permission }
    guard apps.count == 1, let app = apps.first else { throw Failure.client }
    let start = try selectedWindow(app, room: room)
    let output: Data
    if let chat = start.chat {
        let teacher = ProcessInfo.processInfo.environment["BXX_OCR_SENDER"]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard !teacher.isEmpty, teacher.count <= 128, teacher.rangeOfCharacter(from: .controlCharacters) == nil
        else { throw Failure.options }
        output = try encoder.encode(messages(chat, room: room, teacher: teacher))
    } else {
        output = try encoder.encode(read(start.window, bounds: start.bounds, room: room))
    }
    let after = try selectedWindow(app, room: room)
    guard CFEqual(start.window, after.window), start.bounds == after.bounds else { throw Failure.window }
    switch (start.chat, after.chat) {
    case (nil, nil): break
    case let (a?, b?) where CFEqual(a.header, b.header) && CFEqual(a.table, b.table): break
    default: throw Failure.window
    }
    return output
}

// 单次 AX 请求若阻塞，进程超时退出，不输出部分结果。
signal(SIGALRM) { _ in _exit(7) }
alarm(8)
do {
    let data = try run()
    alarm(0)
    FileHandle.standardOutput.write(data)
} catch let failure as Failure { trace("failure=\(failure.rawValue)"); exit(failure.rawValue) }
catch { exit(Failure.unavailable.rawValue) }
