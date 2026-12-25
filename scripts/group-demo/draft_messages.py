# Adapted from loqz99156/wecom-study-group scripts/draft_messages.py
# Revision 1c13ecc041a662eafefabc74836ce6dfcc3a942b, MIT. See LICENSE.wecom-study-group.
"""Convert one full window OCR page to review-only teaching drafts."""

from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any


SCHEMA_VERSION = 1

# 7月6日 下午 10:45  |  下午 5:07  |  上午9:00
WECOM_TIME_RE = re.compile(
    r"^(?:"
    r"(?P<m>\d{1,2})月(?P<d>\d{1,2})日\s*"
    r")?"
    r"(?P<ampm>上午|下午)\s*"
    r"(?P<h>\d{1,2}):(?P<min>\d{2})"
    r"$"
)
RELATIVE_TIME_RE = re.compile(r"(昨天|刚刚|星期[一二三四五六日天]|今天)")
SYSTEM_HINT_RE = re.compile(
    r"(加入了群聊|退出了群聊|修改群名|撤回了一条消息|成为新群主|邀请.*加入)"
)
UI_NOISE_RE = re.compile(
    r"^(发送|按住\s*说话|消息|文件|图片|视频|表情|更多|搜索)$"
)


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
    text: str,
    *,
    context_date: date | None,
    default_year: int,
) -> tuple[datetime | None, date | None, str | None]:
    """Return (absolute_dt, new_context_date, error)."""
    cleaned = re.sub(r"\s+", " ", text.strip())
    if RELATIVE_TIME_RE.search(cleaned) and not WECOM_TIME_RE.match(cleaned):
        return None, context_date, "relative_time"
    match = WECOM_TIME_RE.match(cleaned)
    if not match:
        return None, context_date, "not_time_label"

    hour = int(match.group("h"))
    minute = int(match.group("min"))
    ampm = match.group("ampm")
    if hour < 1 or hour > 12 or minute > 59:
        return None, context_date, "invalid_clock"

    if ampm == "上午":
        hour24 = 0 if hour == 12 else hour
    else:
        hour24 = 12 if hour == 12 else hour + 12

    month = match.group("m")
    day = match.group("d")
    if month and day:
        try:
            ctx = date(default_year, int(month), int(day))
        except ValueError:
            return None, context_date, "invalid_calendar"
    elif context_date is not None:
        ctx = context_date
    else:
        return None, context_date, "missing_date_context"

    try:
        dt = datetime(ctx.year, ctx.month, ctx.day, hour24, minute)
    except ValueError:
        return None, context_date, "invalid_calendar"
    return dt, ctx, None


def is_system_line(text: str) -> bool:
    return bool(SYSTEM_HINT_RE.search(text))


def flatten_lines(pages: list[dict[str, Any]]) -> list[Line]:
    lines: list[Line] = []
    for page_index, page in enumerate(pages):
        for raw in page.get("lines") or []:
            text = str(raw.get("text", "")).strip()
            if not text or UI_NOISE_RE.match(text):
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


def draft_from_page(page: dict, group: str, teacher: str, today: date) -> dict:
    """Target a single window. Unknown senders and incomplete bubbles stay out."""
    x, y, width, height = page["crop"]
    if x or y or width <= 0 or height <= 0 or len(page["lines"]) > 300:
        raise ValueError("expected full window")
    rows = sorted(flatten_lines([page]), key=lambda line: (line.top, line.left))
    messages = []
    result = dict(schema_version=SCHEMA_VERSION, matched=False, draft=True, messages=messages)
    header = re.compile(re.escape(label(group)) + r"(?:\s*[（(]\d{1,5}[）)])?")
    titles = [line for line in rows if line.top < height * .11 and line.score >= .5
              and header.fullmatch(label(line.text))]
    if not group.strip() or not teacher.strip() or len(titles) != 1:
        return result
    result["matched"] = True
    bottom = titles[0].box[3]
    current_time = None
    for i, name in enumerate(rows):
        if name.top <= bottom or name.top > height * .80:
            continue
        stamp, _, _ = parse_wecom_time_label(name.text, context_date=today, default_year=today.year)
        if stamp is not None:
            current_time = stamp.strftime("%Y-%m-%d %H:%M")
            continue
        if label(name.text) != label(teacher) or name.left > width * .32 or name.score < .65:
            continue
        parts = []
        last = name
        left = 0
        for line in rows[i + 1:]:
            # 头像中的字可能排在昵称与正文之间，只排除左侧同一行的头像。
            if not parts and line.box[2] < name.left and line.top < name.box[3]:
                continue
            gap = line.top - last.box[3]
            size = max(1, last.box[3] - last.top)
            if (gap < -size * .35 or gap > size * (.94 if parts else 2.1)
                    or line.box[3] > height * .86 or line.left > width * .4
                    or line.score < .5 or is_system_line(line.text)
                    or WECOM_TIME_RE.match(line.text) or re.fullmatch(r"\d{1,2}[:：]\d{2}", line.text)
                    or label(line.text) == label(teacher)):
                break
            if not parts:
                # 左侧气泡正文应比昵称略向右缩进。不能把下一个昵称当作正文。
                if not name.left < line.left <= name.left + width * .09:
                    break
                left = line.left
            elif abs(line.left - left) > min(width * .025, (left - name.left) * .65):
                break
            parts.append(line.text)
            last = line
        content = "\n".join(parts)
        if content and re.search(r"课前|课后|课堂|作业|本节课|下节课|今天讲|今天学", content):
            messages.append(dict(name=teacher, name_source="ocr_visible", time=current_time,
                                 content=content, review_required=True))
    return result


if __name__ == "__main__":
    try:
        frame = json.load(sys.stdin.buffer)
        output = draft_from_page(frame, os.environ["BXX_OCR_ROOM"], os.environ["BXX_OCR_SENDER"],
                                 date.fromisoformat(os.environ["BXX_OCR_DAY"]))
        print(json.dumps(output, ensure_ascii=True))
    except Exception:
        sys.exit(1)
