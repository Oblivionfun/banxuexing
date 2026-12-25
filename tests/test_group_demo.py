import importlib.util
import sys
import unittest
from datetime import date
from pathlib import Path

spec = importlib.util.spec_from_file_location(
    "draft_messages", Path(__file__).resolve().parents[1] / "scripts/group-demo/draft_messages.py"
)
parser = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = parser
spec.loader.exec_module(parser)


def row(text, x, y, score=1):
    return {"text": text, "box": [x, y, x + min(120, len(text) * 20), y + 20], "score": score}


title = row("示例群（4）", 30, 15)
teacher = row("示例老师", 90, 140)
body = row("数学课后总结", 110, 180)


def parse(*lines):
    return parser.draft_from_page({"crop": [0, 0, 900, 680], "lines": lines},
                                  "示例群", "示例老师", date(2026, 12, 23))


class GroupDemoTest(unittest.TestCase):
    def test_header(self):
        for bad in [row("示例群二", 30, 15), row("示例群", 50, 120), row("示例群", 30, 15, .1)]:
            self.assertFalse(parse(bad, teacher, body)["matched"])
        self.assertFalse(parse(title, title, teacher, body)["matched"])
        self.assertTrue(parse(title, teacher, body)["matched"])

    def test_never_infer_owner(self):
        for name in [row("另一个老师", 90, 140), row("示例老师", 90, 140, .1),
                     row("示例老师", 720, 140), row("示例老师", 90, 85)]:
            self.assertEqual(parse(title, name, body)["messages"], [])
        self.assertEqual(parse(title, body)["messages"], [])
        self.assertEqual(parse(title, teacher, row("收到", 110, 180))["messages"], [])

    def test_avatar_line_breaks_time_and_sender_boundary(self):
        draft = parse(title, row("下午 5:07", 400, 90), teacher, row("数", 30, 150), body,
                      row("作业：第六页", 110, 210), row("示例家长", 90, 240),
                      row("收到", 110, 275))
        self.assertEqual(draft["messages"], [dict(name="示例老师", name_source="ocr_visible",
                         content="数学课后总结\n作业：第六页", time="2026-12-23 17:07", review_required=True)])


if __name__ == "__main__":
    unittest.main()
