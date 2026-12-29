# Adapted from loqz99156/wecom-study-group scripts/draft_messages.py
# Revision 1c13ecc041a662eafefabc74836ce6dfcc3a942b, MIT. See LICENSE.wecom-study-group.
"""Convert one full window of text and positions to review-only drafts."""

from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any


SCHEMA_VERSION = 1
BEIJING = timezone(timedelta(hours=8))

# 群内分隔符。只匹配整行，不能把“今天 15:30 上课”当发送时间。
DATE_PATTERN = (
    r"(?P<relative>今天|昨天|前天|刚刚)|(?P<weekday>(?:星期|周)[一二三四五六日天])|"
    r"(?:(?P<year>\d{4})[年/-])?(?P<m>\d{1,2})[月/-](?P<d>\d{1,2})日?"
)
WECOM_TIME_RE = re.compile(
    rf"(?:(?:{DATE_PATTERN})\s*)?"
    r"(?:(?P<ampm>上午|下午)?\s*(?P<h>\d{1,2})\s*[:：]\s*(?P<min>\d{2}))?"
)
TEACHING_RE = re.compile(r"课前|课后|课堂|作业|本节课|下节课|今天讲|今天学|调课|请假|停课|补课|改期|换课|改[为成到]|更正|推迟|提前|取消|延后|上[一]?条|第.{1,6}[题页项].{0,6}(?:不[交用]|作废|交|收)")
SYSTEM_HINT_RE = re.compile(
    r"(加入了群聊|退出了群聊|修改群名|撤回了一条消息|成为新群主|邀请.*加入|"
    r"\[(图片|文件|语音|视频|表情|小程序|聊天记录|动画表情|链接|位置|名片|红包)[^\]]*\]|"
    r"<msg\b|<xml\b|[\u0000\uFFFC\uFFFD])"
)
UI_NOISE_RE = re.compile(r"^(发送|按住\s*说话|消息|文件|图片|视频|表情|更多|搜索)$")


@dataclass
class Line:
    text: str
    score: float
    box: list[int]
    review_required: bool
    page_index: int

    @property
    def top(self) -> int:
        return int(self.box[1])

    @property
    def left(self) -> int:
        return int(self.box[0])

    @property
    def width(self) -> int:
        return max(0, int(self.box[2]) - int(self.box[0]))


def parse_wecom_time_label(
    match: re.Match, today: date, context_date: date | None, previous: datetime | None,
    now: datetime | None,
) -> tuple[date | None, datetime | None]:
    """A bad separator clears the old time, instead of reusing it for a new day."""
    ctx = context_date
    explicit = True
    if match["relative"]:
        if match["relative"] == "刚刚":
            return today, None
        ctx = today - timedelta(days=("今天", "昨天", "前天").index(match["relative"]))
    elif match["weekday"]:
        weekday = "一二三四五六日".index(match["weekday"][-1].replace("天", "日"))
        ctx = today - timedelta(days=(today.weekday() - weekday) % 7)
    elif match["m"]:
        month, day = int(match["m"]), int(match["d"])
        year = int(match["year"] or today.year)
        if not match["year"] and month > today.month:
            year -= 1  # 例如 1 月 1 日窗口里的 12 月 31 日。
        try:
            ctx = date(year, month, day)
        except ValueError:
            return None, None
    else:
        explicit = False

    if not ctx or ctx.year < 2000 or ctx > today:
        return None, None
    if not match["h"]:
        return ctx, None
    hour, minute = int(match["h"]), int(match["min"])
    if match["ampm"]:
        if not 1 <= hour <= 12:
            return None, None
        hour = hour % 12 + (12 if match["ampm"] == "下午" else 0)
    if hour > 23 or minute > 59:
        return None, None
    stamp = datetime(ctx.year, ctx.month, ctx.day, hour, minute)
    if previous and stamp < previous:
        # 只在明确跨过午夜时延续前一天的日期，不为倒序或错误识别猜测时间。
        if explicit or previous.hour < 20 or hour > 4 or ctx >= today:
            return None, None
        stamp += timedelta(days=1)
    elif previous and not explicit and ctx != today:
        # 历史日期后仅显示钟点，可能仍为旧日，也可能已经切到今天。
        return None, None
    if now and stamp > now:
        return None, None
    return stamp.date(), stamp


def is_system_line(text: str) -> bool:
    return bool(SYSTEM_HINT_RE.search(text))


def flatten_lines(pages: list[dict[str, Any]]) -> list[Line]:
    lines: list[Line] = []
    for page_index, page in enumerate(pages):
        for raw in page.get("lines") or []:
            text = str(raw.get("text", "")).strip()
            if not text:
                continue
            box = raw.get("box") or [0, 0, 0, 0]
            if len(box) != 4:
                continue
            lines.append(
                Line(
                    text=text,
                    score=float(raw.get("score", 0)),
                    box=[int(v) for v in box],
                    review_required=bool(raw.get("review_required", False)),
                    page_index=int(page.get("page_index", page_index)),
                )
            )
    return lines


def label(text: str) -> str:
    return unicodedata.normalize("NFC", text.strip())


def external_chat(rows: list[Line], group: str, width: int, height: int) -> tuple[list[Line], int] | None:
    """主窗口用外部群说明行锚定标题和聊天列。不能拿左栏会话名、右栏成员名当消息。"""
    hints = [r for r in rows if r.top < height * .12 and re.search(r"外部群.*外部联系人", r.text)]
    if not hints:
        return rows, width
    if len(hints) != 1:
        return None
    hint = hints[0]
    candidates = [r for r in rows if r.top < hint.top and abs(r.left - hint.left) <= width * .018
                  and r.box[3] <= hint.top + height * .008 and label(r.text) == label(group)]
    if len(candidates) != 1 or candidates[0].score < .5:
        return None
    start = max(0, min(hint.left, candidates[0].left) - int(width * .01))
    end = min([width] + [r.left - int(width * .012) for r in rows
                         if r.left > width * .6 and re.match(r"^群(?:公告|成员)", r.text)])
    if end - start < width * .32:
        return None
    visible = []
    for line in rows:
        if line.left < start or line.box[2] > end:
            continue
        if line is not candidates[0] and line.top <= hint.box[3]:
            continue
        visible.append(Line(line.text, line.score,
                            [line.left - start, line.top, line.box[2] - start, line.box[3]],
                            line.review_required, line.page_index))
    return visible, end - start


def header_bottom(rows: list[Line], group: str, height: int) -> int | None:
    """Require one clear title, never just a matching sidebar entry."""
    heading = re.compile(re.escape(label(group)) + r"(?:\s*[（(]\d{1,5}[）)])?")
    top = [line for line in rows if line.top < height * .11 and not UI_NOISE_RE.fullmatch(line.text)]
    titles = [line for line in top if heading.fullmatch(label(line.text))]
    if len(titles) != 1 or titles[0].score < .5:
        return None
    title = titles[0]
    for line in top:
        if line is title:
            continue
        if (re.fullmatch(r"[（(]\d{1,5}[）)]", line.text)
                and title.top <= line.box[3] and line.top <= title.box[3]):
            continue
        if line.top <= title.box[3] or re.search(r"[（(]\d{1,5}[）)]$", line.text):
            return None
    return title.box[3]


def bubble_text(rows: list[Line], index: int, width: int, height: int) -> str:
    name = last = rows[index]
    parts = []
    left = 0
    for line in rows[index + 1:]:
        # 头像中的字可能排在昵称与正文之间，只排除左侧同一行的头像。
        if not parts and line.box[2] < name.left and line.top < name.box[3]:
            continue
        gap = line.top - last.box[3]
        size = max(1, last.box[3] - last.top)
        if (gap < -size * .35 or gap > size * (2.15 if parts else 2.1)
                or line.left > width * .4 or label(line.text) == label(name.text)
                or re.search(r"[@＠]微信$", line.text)):
            break
        if not parts:
            # 左侧气泡正文比昵称略向右缩进。不能把下一个昵称当作正文。
            if not name.left < line.left <= name.left + width * .09:
                break
            left = line.left
        elif abs(line.left - left) > min(width * .025, (left - name.left) * .65):
            break
        # 同一气泡内有截断或模糊的续行时，不能把前半段当作完整消息。
        if line.box[3] > height * .86 or line.box[2] >= width or line.score < .5:
            return ""
        # AX 可能把多行正文作为一个文本节点返回。逐行排除界面消息和附件。
        block = [part.strip() for part in line.text.splitlines() if part.strip()]
        if any(is_system_line(part) or UI_NOISE_RE.fullmatch(part)
               or WECOM_TIME_RE.fullmatch(part) or label(part) == label(name.text)
               for part in block):
            return ""
        parts.extend(block)
        last = line
    return "\n".join(parts)


def beijing_time(stamp: datetime | None, mac_clock: bool) -> str | None:
    if stamp is None:
        return None
    if mac_clock:
        # 使用消息当日的系统时区规则。夏令时重复或跳过的时段不能唯一定位。
        if stamp.replace(fold=0).timestamp() != stamp.replace(fold=1).timestamp():
            return None
        stamp = stamp.astimezone(BEIJING)
    return stamp.strftime("%Y-%m-%d %H:%M")


def draft_from_page(page: dict, group: str, teacher: str, today: date, *,
                    now: datetime | None = None, sender_scope: bool = False, mac_clock: bool = False) -> dict:
    """Target a single window. Unknown senders and incomplete bubbles stay out."""
    x, y, width, height = page["crop"]
    if x or y or width <= 0 or height <= 0 or len(page["lines"]) > 300:
        raise ValueError("expected full window")
    rows = sorted(flatten_lines([page]), key=lambda line: (line.top, line.left))
    messages = []
    result = dict(schema_version=SCHEMA_VERSION, matched=False, draft=True, messages=messages)
    region = external_chat(rows, group, width, height)
    if region is None:
        return result
    rows, width = region
    bottom = header_bottom(rows, group, height)
    if not group.strip() or not teacher.strip() or bottom is None:
        return result
    result["matched"] = True
    context_date = today
    current_time = None
    for i, name in enumerate(rows):
        if name.top <= bottom or name.top > height * .80:
            continue
        stamp = WECOM_TIME_RE.fullmatch(name.text)
        # 未知日期格式与低置信度分隔符也要清空先前的时间。
        if ((stamp or re.search(r"\d{1,2}\s*[:：]\s*\d{1,2}$", name.text))
                and width * .28 <= (name.left + name.width / 2) <= width * .72):
            if not stamp or name.score < .5:
                context_date = current_time = None
            else:
                context_date, current_time = parse_wecom_time_label(stamp, today, context_date, current_time, now)
            continue
        who = re.sub(r"[ \t]*[@＠]微信$", "", label(name.text))
        external = who != label(name.text)
        if (who != re.sub(r"[ \t]*[@＠]微信$", "", label(teacher))
                or name.left > width * .32 or name.score < (.5 if external else .65)):
            continue
        content = bubble_text(rows, i, width, height)
        if (content and len(content.encode("utf-16-le")) <= 16000
                and (sender_scope or TEACHING_RE.search(content))):
            sent = beijing_time(current_time, mac_clock)
            messages.append(dict(name=teacher, name_source="ocr_visible", time=sent,
                                 content=content, review_required=True))
    return result


def draft_from_rows(page: dict, group: str, teacher: str, today: date, *,
                    now: datetime | None = None, sender_scope: bool = False, mac_clock: bool = False) -> dict:
    """Keep native message boundaries intact. Never infer a sender from neighbouring rows."""
    rejected = dict(schema_version=SCHEMA_VERSION, matched=False, draft=True, messages=[])
    if (not isinstance(page, dict) or set(page) != {"source", "group", "rows"}
            or page["source"] != "wecom_rows" or page["group"] != group
            or not group.strip() or not teacher.strip()
            or not isinstance(page["rows"], list) or len(page["rows"]) > 300):
        return rejected

    def nickname(value: str) -> str:
        return re.sub(r"[ \t]*[@＠]微信$", "", label(value))

    target = nickname(teacher)
    if not target:
        return rejected
    messages = []
    total = 0
    context_date = today
    previous = pending_time = None
    for row in page["rows"]:
        if not isinstance(row, dict):
            return rejected
        skipped = row.get("skipped") is True
        if skipped:
            if set(row) not in ({"skipped"}, {"skipped", "time"}):
                return rejected
            pending_time = None
            if "time" not in row:
                continue
            row = {"time": row["time"]}
        if (set(row) not in (
                {"time"}, {"name", "body"}, {"name", "body", "time"})
                or not all(isinstance(v, str) and v.strip() for v in row.values())):
            return rejected
        total += sum(len(v.encode("utf-8")) for v in row.values())
        if total > 128_000:
            return rejected
        if "time" in row:
            stamp = WECOM_TIME_RE.fullmatch(row["time"].strip())
            if not stamp:
                return rejected
            context_date, previous = parse_wecom_time_label(stamp, today, context_date, previous, now)
            # 原生端已移除非目标正文，仍需消费该行时间，避免传给下一位发言人。
            pending_time = None if skipped else beijing_time(previous, mac_clock)
        if "body" not in row:
            continue
        # 只使用本行时间或紧邻上方的时间行。下一行不能继承其他人的发送时刻。
        sent, pending_time = pending_time, None
        name, content = row["name"], row["body"]
        if (len(name) > 128 or len(name.splitlines()) != 1
                or len(content.encode("utf-16-le")) > 16000):
            return rejected
        if (nickname(name) != target or is_system_line(content)
                or UI_NOISE_RE.fullmatch(content.strip())
                or (not sender_scope and not TEACHING_RE.search(content))):
            continue
        messages.append(dict(name=teacher, name_source="ax_row", time=sent,
                             content=content, review_required=True))
    return dict(schema_version=SCHEMA_VERSION, matched=True, draft=True, messages=messages)


if __name__ == "__main__":
    try:
        frame = json.load(sys.stdin.buffer)
        mac_clock = os.environ.get("BXX_LOCAL_CLOCK") == "mac"
        now = datetime.now() if mac_clock else datetime.now(BEIJING).replace(tzinfo=None)
        reader = draft_from_rows if "rows" in frame or frame.get("source") == "wecom_rows" else draft_from_page
        output = reader(
            frame, os.environ["BXX_OCR_ROOM"], os.environ["BXX_OCR_SENDER"],
            now.date() if mac_clock else date.fromisoformat(os.environ["BXX_OCR_DAY"]),
            now=now, mac_clock=mac_clock,
            sender_scope=os.environ.get("BXX_LOCAL_SCOPE") == "sender",
        )
        print(json.dumps(output, ensure_ascii=True))
    except Exception:
        sys.exit(1)
