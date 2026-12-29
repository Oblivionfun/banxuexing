import { z } from "zod";
import { isDateString, todayKey } from "@/lib/time";

export const MAX_HISTORY = 50;
export const MAX_FEEDBACK = 1000;
export const MAX_TOPIC = 67;

const studentLabel = /^(?:课上课情况|课上情况|上课情况|学生姓名|学员姓名|学生|学员|姓名)\s*[:：]\s*(.+)$/;
const dateLabel = /^(?:(?:上课|授课)(?:时间|日期)|日期)\s*(?:[:：]\s*|$)/;
const dateStart = /^(\d{4})\s*[年.\/-]\s*(\d{1,2})\s*[月.\/-]\s*(\d{1,2})(?!\d)\s*[日号]?/;
const topicLabel = /^(?:授课主题|课程主题|上课主题|主题|课题)\s*(?:[:：]\s*|$)/;
const clean = (line: string) => line.trim().replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "");
const bareName = (name: string) => name.replace(/\s+/g, "").replace(/同学$/, "");

/** 名字可省略姓氏，单字简称不能可靠判断归属。 */
export function belongsToStudent(owner: string, reported: string) {
  const name = bareName(reported);
  return !reported || (!!name && (bareName(owner) === name || (name.length >= 2 && bareName(owner).endsWith(name))));
}

function removeNames(value: string, owner: string, reported: string) {
  const names = [owner, reported, bareName(owner), bareName(reported)].filter(Boolean).sort((a, b) => b.length - a.length);
  for (const name of names) value = value.replaceAll(name, "");
  return value.trim();
}

export type HistoryRow = { reported: string; date: string; topic: string; note: string };

/** 只拆明确的课次标签和完整日期。没有年份、日期有误时留给教务填写。 */
export function splitHistory(raw: string, owner: string): HistoryRow[] {
  const lines = raw.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  const rows: HistoryRow[] = [];
  let reported = "", date = "", topic = "";
  let notes: string[] = [];
  let hasDate = false;
  function finish() {
    if (notes.length || hasDate || topic || reported) {
      rows.push({
        reported, date,
        topic: removeNames(topic, owner, reported),
        note: removeNames(notes.join("\n"), owner, reported),
      });
    }
    reported = date = topic = "";
    hasDate = false;
    notes = [];
  }
  for (let i = 0; i < lines.length; i++) {
    const line = clean(lines[i]);
    if (/^[-=—]{3,}$/.test(line)) { finish(); continue; }
    const student = studentLabel.exec(line);
    if (student) {
      if (reported || topic || notes.length) finish();
      reported = student[1].trim();
      continue;
    }
    if (dateLabel.test(line) || dateStart.test(line)) {
      if (hasDate) finish();
      hasDate = true;
      let value = line.replace(dateLabel, "");
      if (!value && dateStart.test(clean(lines[i + 1] ?? ""))) value = clean(lines[++i]);
      const match = dateStart.exec(value);
      if (match) {
        const key = [match[1], match[2].padStart(2, "0"), match[3].padStart(2, "0")].join("-");
        if (isDateString(key)) {
          date = key;
          value = value.slice(match[0].length).trim();
        }
      }
      // 带时刻的原文仍可在反馈中查看，不自动推断课长。
      if (value) notes.push(value);
      continue;
    }
    if (!topic && topicLabel.test(line)) {
      let text = line.replace(topicLabel, "");
      const next = clean(lines[i + 1] ?? "");
      if (!text && next && !/[:：]/.test(next) && !dateStart.test(next)) text = clean(lines[++i]);
      topic = text.replace(/^(?:[（(]\d+[）)]|\d+[.、．])\s*/, "");
      continue;
    }
    notes.push(lines[i]);
  }
  finish();
  return rows;
}

const rowSchema = z.object({
  reported: z.string().trim().max(80, "请检查反馈中的学生称呼"),
  date: z.string().refine(value => isDateString(value) && value <= todayKey(), "请填写有效的历史日期"),
  topic: z.string().trim().min(1, "请填写主题").max(MAX_TOPIC, "主题过长，请精简").regex(/^[^\n\r]+$/, "主题请写在一行"),
  note: z.string().trim().min(1, "请填写学习进度").max(MAX_FEEDBACK, "反馈超过 1000 字，请精简或拆分"),
}).strict();

export const historySchema = z.object({
  confirm: z.literal(true, { message: "请确认归档" }),
  owner: z.string().trim().min(1).max(100),
  subjectId: z.number().int().positive("请选择科目"),
  rows: z.array(rowSchema).min(1, "请至少保留一节课").max(MAX_HISTORY, "每次最多归档 50 节课"),
}).strict().superRefine(({ owner, rows }, ctx) => {
  rows.forEach(({ reported, topic, note }, i) => {
    const invalid = !belongsToStudent(owner, reported)
      || [topic, ...note.split("\n")].some(line => studentLabel.test(clean(line)));
    if (invalid || removeNames(note, owner, reported) !== note || removeNames(topic, owner, reported) !== topic) {
      ctx.addIssue({ code: "custom", path: ["rows", i], message: "请核对学生归属并移除反馈里的姓名" });
    }
  });
});

export type HistoryBatch = z.infer<typeof historySchema>;
