import importlib.util
import json
import os
import subprocess
import sys
import time
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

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


def parse(*lines, **options):
    return parser.draft_from_page({"crop": [0, 0, 900, 680], "lines": lines},
                                  "示例群", "示例老师", date(2026, 12, 23), **options)


def run_reader(lines=None, *, frame=None, **env):
    if frame is None:
        frame = dict(crop=[0, 0, 900, 680], lines=lines)
    output = subprocess.run(
        [sys.executable, "-I", "-B", parser.__file__],
        env={"BXX_OCR_ROOM": "示例群", "BXX_OCR_SENDER": "示例老师",
             "BXX_OCR_DAY": "2026-12-23", **env},
        input=json.dumps(frame), text=True,
        capture_output=True, check=True,
    )
    return json.loads(output.stdout)["messages"]


def native(*rows):
    return dict(source="wecom_rows", group="示例群", rows=list(rows))


class NativeRowTest(unittest.TestCase):
    def read(self, frame, **options):
        return parser.draft_from_rows(frame, "示例群", "示例老师", date(2026, 12, 23), **options)

    def test_native_messages_keep_exact_boundaries_and_original_date(self):
        text = "周二 12月22日 课后反馈：\n\n  1. 完成例题，订正（2）。\n\n作业：复习！"
        result = self.read(native(
            {"time": "星期二 23:27", "name": "示例老师@微信", "body": text},
            {"name": "示例同学", "body": "下节课带试卷"},
            {"time": "今天 08:10"},
            {"name": "示例老师 ＠微信", "body": "课前准备：作业本。"},
        ))
        self.assertEqual(result, dict(schema_version=1, matched=True, draft=True, messages=[
            dict(name="示例老师", name_source="ax_row", time="2026-12-22 23:27",
                 content=text, review_required=True),
            dict(name="示例老师", name_source="ax_row", time="2026-12-23 08:10",
                 content="课前准备：作业本。", review_required=True),
        ]))

    def test_native_clock_rollover_does_not_change_body(self):
        text = "周二 课后总结\n\n作业：复习第一节。"
        frame = native({"time": "星期二 23:27"}, {"name": "示例老师", "body": text})
        try:
            with patch.dict(os.environ, TZ="Etc/GMT+8"):
                time.tzset()
                result = self.read(frame, mac_clock=True)["messages"]
        finally:
            time.tzset()
        self.assertEqual(result[0]["content"], text)
        self.assertEqual(result[0]["time"], "2026-12-23 15:27")

    def test_native_omitted_speaker_consumes_timestamp_without_disclosing_text(self):
        row = {"name": "示例老师", "body": "数学作业：复习"}
        for omitted in ({"skipped": True}, {"skipped": True, "time": "今天 09:15"}):
            result = self.read(native({"time": "今天 09:10"}, omitted, row))
            self.assertTrue(result["matched"])
            self.assertIsNone(result["messages"][0]["time"])
        for bad in ({"skipped": 1}, {"skipped": True, "body": "作业"}, {"skipped": True, "time": 5}):
            self.assertFalse(self.read(native(bad, row))["matched"])

    def test_native_scope_and_sender(self):
        frame = native(
            {"name": "示例老师助教@微信", "body": "作业1"},
            {"name": "示例老师@微信号", "body": "作业2"},
            {"name": "示例老师@微信@微信", "body": "作业3"},
            {"name": "示例老师", "body": "[图片]"},
            {"name": "示例老师", "body": "示例老师撤回了一条消息"},
            {"name": "示例同学", "body": "作业4", "time": "昨天 16:00"},
            {"name": "示例老师", "body": "请留意通知。"},
        )
        self.assertEqual(run_reader(frame=frame), [])
        self.assertEqual(run_reader(frame=frame, BXX_LOCAL_SCOPE="sender"),
                         [dict(name="示例老师", name_source="ax_row", time=None,
                               content="请留意通知。", review_required=True)])

    def test_invalid_frames_never_emit_partial_results(self):
        valid = {"name": "示例老师", "body": "课后作业"}
        for frame in (dict(native(valid), group="示例群（4）"), dict(native(valid), group="示例群二"),
                      dict(native(valid), source="unknown"), dict(native(valid), rows=None),
                      native(valid, {"body": "作业"}), native(valid, {"name": 3, "body": "作业"}),
                      native(valid, dict(valid, time="未知")), native(valid, dict(valid, body="😀" * 4001)),
                      native(*([valid] * 301)), native(*([dict(valid, body="作" * 8000)] * 6))):
            self.assertEqual(self.read(frame), dict(schema_version=1, matched=False, draft=True, messages=[]))


class GroupDemoTest(unittest.TestCase):
    def test_main_external_group_isolates_both_sidebars_and_keeps_paragraphs(self):
        lines = [row("示例群", 24, 20), row("示例老师＠微信", 30, 130), row("作业：错误左栏", 42, 168),
                 row("示例群", 300, 18, .5), row("由微信用户创建的外部群，含8位外部联系人", 301, 43),
                 row("群公告", 780, 88), row("示例老师＠微信", 780, 190), row("作业：错误右栏", 789, 222),
                 row("星期二 18:00", 490, 152, .5), row("示例老师＠微信", 300, 200, .5),
                 row("数学作业：复习", 311, 240), row("语文作业：背诵", 311, 298),
                 row("示例家长@微信", 301, 333), row("其他人的消息", 311, 370)]
        found = parse(*lines)
        self.assertTrue(found["matched"])
        self.assertEqual([m["content"] for m in found["messages"]], ["数学作业：复习\n语文作业：背诵"])
        self.assertEqual(found["messages"][0]["time"], "2026-12-22 18:00")
        lines[3] = row("其他群", 300, 18)
        self.assertFalse(parse(*lines)["matched"])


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

    def test_sidebar_name_or_conflicting_titles_fail_closed(self):
        other = row("无关群（7）", 360, 15)
        for headers in [(title, other), (other, row("示例群", 55, 49)),
                        (title, row("无关群", 310, 15))]:
            result = parse(*headers, teacher, body)
            self.assertFalse(result["matched"])
            self.assertEqual(result["messages"], [])
        self.assertTrue(parse(row("示例群", 30, 15), row("(4)", 100, 16), teacher, body)["matched"])

    def test_missing_continuation_drops_the_entire_message(self):
        self.assertFalse(parse(title, teacher, body, row("第六页", 110, 210, .3))["messages"])
        self.assertFalse(parse(title, row("示例老师", 90, 500), row("课后总结", 110, 540),
                               row("第三题", 110, 570))["messages"])
        self.assertFalse(parse(title, teacher, row("作业" * 4001, 110, 180))["messages"])
        self.assertFalse(parse(title, teacher, row("作业" + "🙌" * 4000, 110, 180))["messages"])

    def test_ax_multiline_and_non_text_items(self):
        heading = dict(text="示例群", box=[0, 0, 900, 20], score=1)
        multiline = dict(text="数学课后总结\r\n今天学习了二次函数。\n作业：第六页", box=[110, 180, 380, 270], score=1)
        result = parse(heading, teacher, multiline, row("示例家长", 90, 281), row("收到", 110, 315))
        self.assertEqual(result["messages"][0]["content"], "数学课后总结\n今天学习了二次函数。\n作业：第六页")
        for text in ("示例老师撤回了一条消息", "[语音] 12″", "[图片]", "作业\n[文件] 第六页.pdf", "发送",
                     "作业[图片]", "[名片]", "图片\uFFFC"):
            self.assertFalse(parse(heading, teacher, row(text, 110, 180), sender_scope=True)["messages"])

    def test_sender_mode_via_environment_is_explicit_and_keeps_the_target(self):
        lines = [title, teacher, row("请查收", 110, 180),
                 row("另一位老师", 90, 230), row("不接收", 110, 270)]
        for scope in ("sender", "teaching", "unknown"):
            bodies = [m["content"] for m in run_reader(lines, BXX_LOCAL_SCOPE=scope)]
            self.assertEqual(bodies, ["请查收"] if scope == "sender" else [])

    def test_mac_clock_uses_local_calendar_then_converts_to_beijing(self):
        lines = [title, row("昨天 23:17", 400, 90), teacher, body]
        result = run_reader(lines, BXX_OCR_DAY="2001-01-01", TZ="Etc/GMT+8", BXX_LOCAL_CLOCK="mac")
        today = datetime.now(timezone(timedelta(hours=-8))).date()
        self.assertEqual(result[0]["time"], today.isoformat() + " 15:17")
        result = run_reader(lines, BXX_OCR_DAY="2001-01-01", TZ="Etc/GMT+8")
        self.assertEqual(result[0]["time"], "2000-12-31 23:17")

    def test_clock_for_historical_day_uses_that_days_offset(self):
        for text, expected in {
            "2024-01-01 10:00": "2024-01-02 02:00", "2024-08-01 10:00": "2024-08-02 01:00",
            "2024-03-10 02:30": None, "2024-11-03 01:30": None,
        }.items():
            lines = [title, row(text, 400, 90), teacher, body]
            result = run_reader(lines, TZ="America/Los_Angeles", BXX_LOCAL_CLOCK="mac")
            self.assertEqual(result[0]["time"], expected, text)

    def test_chinese_clock_and_date_labels(self):
        for text, expected in {
            "昨天下午 3:30": "2026-12-22 15:30", "今天 00：05": "2026-12-23 00:05",
            "星期一 13:45": "2026-12-21 13:45", "周天 上午12:15": "2026-12-20 00:15",
            "7月6日 下午 12:45": "2026-07-06 12:45", "2025年1月3日 07:15": "2025-01-03 07:15",
            "2026-12-01 17:20": "2026-12-01 17:20", "10:28": "2026-12-23 10:28",
        }.items():
            with self.subTest(label=text):
                result = parse(title, row(text, 400, 90), teacher, body)
                self.assertEqual(result["messages"][0]["time"], expected)

    def test_invalid_time_does_not_inherit_previous_separator(self):
        for text in ("星期一 25:00", "刚刚", "2027年1月1日 07:30", "23:59", "今天 23:59", "2月30日 12:00", "上周一 11:45"):
            result = parse(title, row("昨天 16:08", 400, 50), row(text, 400, 91), teacher, body,
                           now=datetime(2026, 12, 23, 16, 20))
            self.assertIsNone(result["messages"][0]["time"], text)
        self.assertIsNone(parse(title, teacher, body)["messages"][0]["time"])

    def test_year_boundary_and_midnight(self):
        lines = [title, row("12月31日 23:56", 390, 90), teacher, body,
                 row("00:08", 390, 240), row("示例老师", 90, 300), row("课后作业", 110, 340)]
        result = parser.draft_from_page(dict(crop=[0, 0, 900, 680], lines=lines),
                                        "示例群", "示例老师", date(2027, 1, 1))
        self.assertEqual([m["time"] for m in result["messages"]],
                         ["2026-12-31 23:56", "2027-01-01 00:08"])

    def test_avatar_line_breaks_time_and_sender_boundary(self):
        draft = parse(title, row("下午 5:07", 400, 90), teacher, row("数", 30, 150), body,
                      row("作业：第六页", 110, 210), row("示例家长", 90, 240),
                      row("收到", 110, 275))
        self.assertEqual(draft["messages"], [dict(name="示例老师", name_source="ocr_visible",
                         content="数学课后总结\n作业：第六页", time="2026-12-23 17:07", review_required=True)])


if __name__ == "__main__":
    unittest.main()
