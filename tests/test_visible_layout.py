"""用内存控件树测试 Swift 的群窗口定位，既不启动企微也不申请辅助功能。"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


READER = Path(__file__).resolve().parents[1] / "scripts/group-demo/visible-text.swift"

FAKES = r"""
import Foundation
import ApplicationServices

enum Failure: Error { case window, unavailable, forbidden }
func trace(_ status: String) {}

final class AXUIElement {
    let role: String
    let fields: [String: Any]
    let protected: Bool
    init(_ role: String, _ fields: [String: Any] = [:], protected: Bool = false) {
        self.role = role
        self.fields = fields
        self.protected = protected
    }
}

func attribute(_ node: AXUIElement, _ key: String) throws -> Any? {
    if key == kAXRoleAttribute { return node.role }
    if node.protected { throw Failure.forbidden }
    return node.fields[key]
}
"""

SCENARIO = r"""
let mode = CommandLine.arguments[1]
let room = "示例群"
let field = AXUIElement(kAXTextFieldRole, [kAXValueAttribute: mode == "wrong" ? room + "二" : room])
let add = AXUIElement(kAXButtonRole, [kAXDescriptionAttribute: "添加群成员"])
let info = AXUIElement(kAXButtonRole, [kAXTitleAttribute: "聊天信息"])
let table = AXUIElement(kAXTableRole, protected: true)
let divider = AXUIElement(kAXSplitterRole)
// 会话列表、输入区和成员列表只能获取角色，不能访问内容。
let outside = AXUIElement(kAXScrollAreaRole, protected: true)
let search = AXUIElement(kAXTextFieldRole, protected: true)
let wrapped = mode == "nested" || mode == "navigation"
func group(_ children: [AXUIElement]) -> AXUIElement {
    AXUIElement(kAXGroupRole, [kAXChildrenAttribute: children])
}
let tables = mode == "two-tables" ? [table, AXUIElement(kAXTableRole)] : [table]
let history = AXUIElement(kAXScrollAreaRole, [kAXChildrenAttribute: wrapped ? [group(tables)] : tables],
                          protected: mode == "wrong" || mode == "two-titles")
let header = mode == "two-titles" ? [add, field, field, info] : [add, field, info]
let panes = [history, divider, outside, divider, outside]
let controls = wrapped
    ? [group([group(header)]), AXUIElement(kAXSplitGroupRole, [kAXChildrenAttribute: [group(panes)]])]
    : header + panes
let children = [search, outside, divider] + controls
let key = mode == "navigation" ? "AXChildrenInNavigationOrder" : kAXChildrenAttribute
let window = AXUIElement(kAXWindowRole, [key: children])
if let found = try mainChat(window, room: room) {
    print(found.header === field && found.table === table ? "matched" : "unexpected")
} else {
    print("rejected")
}
"""


@unittest.skipUnless(sys.platform == "darwin", "需要 macOS Swift SDK")
class VisibleLayoutTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        source = READER.read_text(encoding="utf-8")
        chat = source[source.index("private struct Chat {"):source.index("private struct Selection {")]
        logic = source[source.index("private func string("):source.index("private func selectedWindow(")]
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        folder = Path(temp.name)
        main = folder / "main.swift"
        main.write_text(FAKES + chat + logic + SCENARIO, encoding="utf-8")
        cls.program = folder / "layout-test"
        subprocess.run(["xcrun", "swiftc", str(main), "-o", str(cls.program)], cwd=folder, check=True)

    def check_layout(self, mode, expected):
        result = subprocess.run([self.program, mode], cwd=self.program.parent,
                                text=True, capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), expected)

    def test_only_chat_history_is_selected(self):
        for mode in ("flat", "nested", "navigation"):
            with self.subTest(mode=mode):
                self.check_layout(mode, "matched")

    def test_wrong_or_ambiguous_group_does_not_open_history(self):
        for mode in ("wrong", "two-titles"):
            with self.subTest(mode=mode):
                self.check_layout(mode, "rejected")

    def test_ambiguous_history_table_is_rejected(self):
        self.check_layout("two-tables", "rejected")


if __name__ == "__main__":
    unittest.main()
