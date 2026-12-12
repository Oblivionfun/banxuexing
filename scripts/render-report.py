"""从已保存的学习档案生成可搜索的 A4 PDF。"""
import json
import os
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import Color, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

# 对应 DESIGN.md 的 brand、ink、ink-3、rule 与 brand-tint。
BRAND = Color(35/255, 64/255, 168/255)
INK = Color(20/255, 22/255, 26/255)
MUTED = Color(107/255, 114/255, 128/255)
RULE = Color(227/255, 230/255, 235/255)
TINT = Color(232/255, 237/255, 250/255)
WIDTH, HEIGHT = A4
MARGIN = 48
CONTENT_WIDTH = WIDTH - 2 * MARGIN - 12
TITLE = "高考全年个性化陪伴方案"


def register_fonts():
    regular = os.environ.get("REPORT_FONT") or next(
        (candidate for candidate in (
            "/System/Library/Fonts/STHeiti Light.ttc",
            "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
            "/usr/share/fonts/truetype/arphic-gbsn00lp/gbsn00lp.ttf",
        ) if Path(candidate).is_file()),
        None,
    )
    if not regular:
        sys.exit("请用 REPORT_FONT 指定含简体中文字形的 TrueType 字体（TTF/TTC）。")
    mac_bold = "/System/Library/Fonts/STHeiti Medium.ttc"
    bold = os.environ.get("REPORT_BOLD_FONT") or (
        mac_bold if regular == "/System/Library/Fonts/STHeiti Light.ttc" and Path(mac_bold).is_file() else regular
    )
    pdfmetrics.registerFont(TTFont("Report", regular))
    pdfmetrics.registerFont(TTFont("ReportBold", bold))


def paragraph(text, size=11, color=INK, bold=False, after=0, keep=False):
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(text))
    return Paragraph(escape(text).replace("\n", "<br/>"), ParagraphStyle(
        "report", fontName="ReportBold" if bold else "Report", fontSize=size,
        leading=size * 1.5, wordWrap="CJK", textColor=color, spaceAfter=after, keepWithNext=keep,
    ))


def heading(text, size=19):
    return paragraph(text, size, BRAND, bold=True, after=8, keep=True)


def prose(text):
    # 照录站内文字，去掉常用 Markdown 标记；保留算式中的单个星号。
    text = re.sub(r"(?m)^#{1,6}\s+", "", text)
    text = re.sub(r"\*\*([^*\n]+)\*\*", r"\1", text)
    return paragraph(text.strip(), after=7)


def overview(rows):
    header = ["日期", "时间", "科目 / 老师", "主题", "状态"]
    widths = [76, 82, 110, CONTENT_WIDTH - 327, 59]
    table = Table(
        [[paragraph(x, 10, white, bold=True) for x in header]]
        + [[paragraph(x, 10) for x in row] for row in rows],
        colWidths=widths, repeatRows=1, splitInRow=1, hAlign="LEFT",
    )
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (-1, 0), BRAND),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, TINT]),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    return table


def lesson_title(lesson):
    return lesson["topic"] or lesson["subject"] + "课"


def lesson_fields(lesson):
    if lesson["status"] == "planned":
        return [("课前计划", lesson["planMd"]), ("课前准备", lesson["planPrep"])]
    return [
        ("课后纪要", lesson["summaryMd"]),
        ("课后作业", lesson["homework"]),
        ("下节准备", lesson["prep"]),
        ("课前计划", lesson["planMd"]),
        ("课前准备", lesson["planPrep"]),
    ]


def build(data, output):
    global TITLE
    window = data.get("window")
    TITLE = "21 天学习回顾" if window else TITLE
    student = data["student"]
    lessons = data["lessons"]
    done = sum(lesson["status"] == "done" for lesson in lessons)
    upcoming = sum(lesson["status"] == "planned" for lesson in lessons)
    story = [
        Spacer(1, 92),
        paragraph("伴学星  /  学习档案", 15, white, bold=True, after=64),
        paragraph(TITLE if window else "高考全年\n个性化陪伴方案", 34, white, bold=True, after=32),
        paragraph(student["name"], 22, white, bold=True, after=8),
        paragraph(student["grade"], 13, white, after=25),
        paragraph(f"{window}  /  已上课 {done} 节" if window else f"已上课 {done} 节  /  待上课 {upcoming} 节", 13, white, after=8),
        paragraph(f"档案更新于 {data['generatedAt']}", 11, white),
        PageBreak(),
        heading("阶段学习回顾" if window else "学生学情与全年规划"),
    ]
    if not window and student["intro"].strip():
        story.append(prose(student["intro"]))
    if window:
        story.append(paragraph(window + "，仅统计已完成课程。", after=10))
        for name in dict.fromkeys(item["subject"] for item in lessons):
            items = [item for item in lessons if item["subject"] == name]
            story.append(paragraph(f"{name}　{len(items)} 节，已填写纪要 {sum(bool(i['summaryMd'].strip()) for i in items)} 节", after=6))
        if not lessons:
            story.append(paragraph("期间暂无已完成课程。"))
    for label, value in ([] if window else [("当前学情", data["profile"]), ("全年规划", data["plan"])]):
        story.append(heading(label, 14))
        story.append(prose(value) if value.strip() else paragraph("工作人员尚未填写。", color=MUTED, after=9))

    teachers = [subject for subject in data["subjects"] if subject["teacherName"] or subject["planMd"].strip()]
    if teachers and not window:
        story.append(heading("各科老师与教学安排", 15))
        for subject in teachers:
            story.append(heading("  /  ".join(filter(None, [subject["name"], subject["teacherName"]])), 12))
            if subject.get("bio"):
                story.append(prose(subject["bio"]))
            story.append(prose(subject["planMd"]) if subject["planMd"].strip() else Spacer(1, 1))

    if data.get("practice"):
        story.append(heading("自测与复习", 15))
        for row in data["practice"]:
            result = ("已答对" if row.get("correct") else "需再练") if row.get("date") else "待复测"
            story.append(prose("  /  ".join(filter(None, [row["title"], row["heading"], row.get("date"), result, row.get("note")]))))
    finished = [lesson for lesson in lessons if lesson["status"] == "done"]
    selected = set(data["highlights"]) or {lesson["id"] for lesson in finished[-3:]}
    recent = [lesson for lesson in reversed(finished) if lesson["id"] in selected]
    if recent:
        story.extend([Spacer(1, 12), heading("近期课程回顾")])
        for lesson in recent:
            story.append(heading(f"{lesson['date']}  /  {lesson_title(lesson)}", 12))
            for label, content in lesson_fields(lesson)[:3]:
                if content.strip():
                    excerpt = content.strip()
                    if len(excerpt) > 260:
                        excerpt = excerpt[:260] + "……（见后文完整记录）"
                    story.append(prose(f"{label}  {excerpt}"))
            if not any(content.strip() for _, content in lesson_fields(lesson)[:3]):
                story.append(paragraph("老师尚未填写课后纪要或任务。", color=MUTED, after=7))

    story.extend([PageBreak(), heading("课程总览")])
    rows = [
        [lesson["date"], f"{lesson['startTime']}–{lesson['endTime']}",
         " / ".join(filter(None, [lesson["subject"], lesson["teacher"]])),
         lesson_title(lesson), lesson["statusLabel"]]
        for lesson in lessons
    ]
    story.append(overview(rows) if rows else paragraph("学习档案尚未添加课程。", color=MUTED))

    recorded = [
        lesson for lesson in lessons if lesson["status"] != "cancelled"
        and (lesson["attachments"] or any(value.strip() for _, value in lesson_fields(lesson)))
    ]
    if recorded:
        story.extend([PageBreak(), heading("课程纪要与附件")])
    for lesson in recorded:
        story.append(heading(f"{lesson['date']}  {lesson['startTime']}  /  {lesson_title(lesson)}", 14))
        for label, content in lesson_fields(lesson):
            if content.strip():
                story.append(paragraph(label, 10, MUTED, bold=True, keep=True))
                story.append(prose(content))
        if lesson["attachments"]:
            story.append(paragraph("课堂附件（原文件可在网站课程页查看）", 10, MUTED, bold=True, keep=True))
            for filename in lesson["attachments"]:
                story.append(paragraph(filename, 10, after=3))
        story.append(Spacer(1, 10))

    def cover(canvas, _doc):
        canvas.setFillColor(BRAND)
        canvas.rect(0, 0, WIDTH, HEIGHT, fill=1, stroke=0)
        canvas.setStrokeColor(TINT)
        for y in (HEIGHT - 65, 90):
            canvas.line(MARGIN, y, WIDTH - MARGIN, y)
        canvas.setFont("Report", 10)
        canvas.setFillColor(white)
        canvas.drawString(MARGIN, 65, "来自伴学星学习档案")

    def interior(canvas, doc):
        canvas.setStrokeColor(RULE)
        for y in (HEIGHT - 48, 45):
            canvas.line(MARGIN, y, WIDTH - MARGIN, y)
        canvas.setFillColor(MUTED)
        canvas.setFont("Report", 9)
        canvas.drawString(MARGIN, HEIGHT - 36, "伴学星  /  " + TITLE)
        canvas.drawString(MARGIN, 28, f"学习档案  /  {data['generatedAt']}")
        canvas.drawRightString(WIDTH - MARGIN, 28, str(doc.page))

    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=MARGIN, rightMargin=MARGIN,
                            topMargin=67, bottomMargin=60, title=TITLE, author="伴学星")
    doc.build(story, onFirstPage=cover, onLaterPages=interior)


if __name__ == "__main__":
    register_fonts()
    build(json.load(sys.stdin), sys.stdout.buffer if sys.argv[1] == "-" else sys.argv[1])
