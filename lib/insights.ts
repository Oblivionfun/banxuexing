import { z } from "zod";
import type { Mark } from "@/lib/assessment";
import { focusTopics, scoreChange } from "@/lib/assessment";
import { addDays, isDateString, todayKey } from "@/lib/time";

export type StudySubject = { id: number; name: string; hue: number; teacherName: string };
export type StudyWindow = { end: string; days: number; subjectId: number };
export const windowInput = z.object({
  end: z.string().refine((s) => isDateString(s) && s >= "1901-01-01" && s <= todayKey()),
  days: z.number().refine((n) => [7, 21, 90].includes(n)),
  subjectId: z.number().int().nonnegative(),
});
export function studyWindow(
  days: unknown,
  end: unknown,
  subject: unknown,
  today: string,
  subjects: StudySubject[],
): StudyWindow {
  const date = typeof end === "string" && isDateString(end) && end >= "1901-01-01" && end <= today ? end : today;
  return {
    end: date,
    days: days === "7" ? 7 : days === "90" ? 90 : 21,
    subjectId: subjects.find((s) => String(s.id) === subject)?.id ?? 0,
  };
}
export function periodBounds({ end, days }: StudyWindow) {
  const start = addDays(end, 1 - days);
  return { start, end, before: addDays(start, -days), priorEnd: addDays(start, -1) };
}
export function insightLink(
  scope: StudyWindow,
  options: { subjectId?: number; source?: string; anchor?: string } = {},
) {
  const q = new URLSearchParams({ end: scope.end, days: String(scope.days) });
  const id = options.subjectId ?? scope.subjectId;
  if (id) q.set("subject", String(id));
  if (options.source) q.set("from", options.source);
  return "/admin/insights?" + q.toString() + (options.anchor ? "#" + options.anchor : "");
}
export type StudySource = {
  done: { id: number; subjectId: number; date: string; topic: string; summary: string; homework: string }[];
  materials: { id: number; subjectId: number; title: string; note: string; date: string; category: string }[];
  group: { id: number; date: string; kind: string; subject: string; text: string }[];
  revisits: {
    id: number;
    subjectId: number;
    date: string;
    deckId: number;
    page: number;
    correct: boolean;
    heading: string;
  }[];
  assessments: {
    id: number;
    subjectId: number;
    date: string;
    examId: number;
    title: string;
    earned: number;
    possible: number;
    marks: Mark[];
  }[];
};
export type Evidence = {
  key: string;
  subjectId: number;
  date: string;
  kind: string;
  title: string;
  detail: string;
  href?: string;
  sourceId: number;
  // 同卷或同题只有最近一次仍未通过时才作为当前跟进依据。
  assessment?: StudySource["assessments"][number];
  review?: StudySource["revisits"][number];
};
export function studyEvents(s: StudySource, subjects: StudySubject[], subjectId: number): Evidence[] {
  const all: Evidence[] = [];
  for (const l of s.done)
    all.push({
      key: "L" + l.id,
      sourceId: l.id,
      subjectId: l.subjectId,
      date: l.date,
      kind: "课堂",
      title: l.topic || "已上课",
      detail: [l.summary, l.homework ? "布置作业 · " + l.homework : ""].filter(Boolean).join("\n"),
      href: "/admin/lessons/" + l.id,
    });
  for (const m of s.materials)
    all.push({
      key: "M" + m.id,
      sourceId: m.id,
      subjectId: m.subjectId,
      date: m.date,
      kind: m.category === "notes" ? "笔记" : "资料",
      title: m.title.replace(/^\d{4}-\d{2}-\d{2} · /, ""),
      detail: m.note,
      href: "/admin/materials/" + m.id,
    });
  for (const g of s.group) {
    if (!["feedback", "assignment"].includes(g.kind)) continue;
    const matches = subjects.filter((sub) => g.subject.trim() === sub.name);
    const sid = matches.length === 1 ? matches[0].id : 0;
    all.push({
      key: "G" + g.id,
      sourceId: g.id,
      subjectId: sid,
      date: g.date,
      kind: g.kind === "feedback" ? "群反馈" : "群作业",
      title: g.kind === "feedback" ? "课后反馈" : "布置作业",
      detail: g.text,
    });
  }
  for (const r of s.revisits)
    all.push({
      key: "R" + r.id,
      sourceId: r.id,
      subjectId: r.subjectId,
      date: r.date,
      kind: "复测",
      title: r.heading || "课件复测",
      detail: r.correct ? "该题本次复测通过" : "该题本次复测未通过",
      href: "/admin/courseware/" + r.deckId,
      review: r,
    });
  for (const a of s.assessments) {
    const gaps = focusTopics(a.marks);
    const detail = [
      a.earned + " / " + a.possible + " 分",
      ...gaps.map((g) => g.topic + " · 第 " + g.numbers.join("、") + " 题失 " + g.lost + " 分"),
    ].join("\n");
    all.push({
      key: "A" + a.id,
      sourceId: a.id,
      subjectId: a.subjectId,
      date: a.date,
      kind: a.examId ? "专项卷" : "校内考试",
      title: a.title,
      detail,
      href: a.examId ? "/admin/exams/" + a.examId + "#scores" : "#score-" + a.id,
      assessment: {
        id: a.id,
        subjectId: a.subjectId,
        date: a.date,
        title: a.title,
        earned: a.earned,
        possible: a.possible,
        marks: a.marks,
        examId: a.examId,
      },
    });
  }
  return all
    .filter(
      (e) =>
        (!subjectId || e.subjectId === subjectId) && (!e.subjectId || subjects.some((s) => s.id === e.subjectId)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.key[0].localeCompare(b.key[0]) || b.sourceId - a.sourceId);
}
export function analyzeWindow(input: StudySource, subjects: StudySubject[], scope: StudyWindow) {
  const { start, end, before, priorEnd } = periodBounds(scope);
  const all = studyEvents(input, subjects, scope.subjectId).filter((r) => r.date >= before && r.date <= end);
  const rows = all.filter((r) => r.date >= start);
  const prior = all.filter((r) => r.date < start);
  const taught = rows.filter((e) => e.kind === "课堂");
  const withSummary = new Set(input.done.filter((r) => r.summary.trim()).map((r) => r.id));
  const missing = taught.filter((e) => !withSummary.has(e.sourceId));
  // 同一天的群反馈和历史补录可能来自同一节课，只取一条供交接，原始条目全部保留在时间线。
  const progress = rows.filter(
    (row) =>
      row.subjectId &&
      (row.kind === "课堂"
        ? withSummary.has(row.sourceId)
        : (row.kind === "笔记" || row.kind === "群反馈") && row.detail.trim()),
  );
  const latest = progress[0];
  const earlier = latest && progress.find((row) => row.subjectId === latest.subjectId && row.date < latest.date);
  const tests = rows.filter((e) => e.assessment);
  const seen = new Set<string>();
  const unresolved: { row: Evidence; description: string; action: string; count: number }[] = [];
  let regained = 0;
  for (const row of rows) {
    const a = row.assessment,
      r = row.review;
    const question = a?.examId ? "A" + a.examId : r ? "R" + r.deckId + "-" + r.page : "";
    if (!question || seen.has(question)) continue;
    seen.add(question);
    if (r) {
      if (!r.correct)
        unresolved.push({
          row,
          count: 1,
          description: "最近一次复测未通过",
          action: "请学生独立重做并说明第一步的依据，记录完成情况。",
        });
    } else if (a) {
      const prev = all.find((e) => e.assessment?.examId === a.examId && e.key !== row.key)?.assessment;
      const { restored, repeated } = scoreChange(a.marks, prev?.marks ?? []);
      regained += restored.length;
      const gaps = focusTopics(a.marks);
      const count = a.marks.filter((m) => m.score < m.max).length;
      if (count) {
        const highlight = repeated.length ? "第 " + repeated.join("、") + " 题连续两次失分。" : "";
        unresolved.push({
          row,
          count,
          description: highlight + "按考点合计，" + gaps[0].topic + "失分最多（共失 " + gaps[0].lost + " 分）。",
          action: "请学生重做第 " + gaps[0].numbers.join("、") + " 题，说明失分步骤，再独立完成一道同类变式。",
        });
      }
    }
  }
  const breakdown = subjects
    .filter((s) => !scope.subjectId || scope.subjectId === s.id)
    .map((s) => {
      const current = rows.filter((e) => e.subjectId === s.id);
      const feedback =
        progress.find((e) => e.subjectId === s.id) ?? current.find((e) => e.kind === "笔记" || e.kind === "课堂");
      return {
        ...s,
        current,
        feedback,
        lessons: current.filter((e) => e.kind === "课堂").length,
        prior: prior.filter((e) => e.subjectId === s.id && e.kind === "课堂").length,
        test: current.find((e) => e.assessment)?.assessment,
        pending: unresolved.filter((u) => u.row.subjectId === s.id).reduce((n, u) => n + u.count, 0),
      };
    })
    .filter((r) => scope.subjectId || r.current.length || r.prior)
    .sort((a, b) => b.pending - a.pending || b.current.length - a.current.length);
  return {
    rows,
    recent: earlier ? [latest, earlier] : latest ? [latest] : [],
    breakdown,
    taught,
    tests,
    missing,
    start,
    end,
    before,
    priorEnd,
    regained,
    unresolved,
    pending: unresolved.reduce((n, u) => n + u.count, 0),
    priorLessons: prior.filter((e) => e.kind === "课堂").length,
  };
}
export type Snapshot = ReturnType<typeof analyzeWindow>;
export function suggestFollowUp(row: Evidence, snapshot: Snapshot) {
  const signal = snapshot.unresolved.find((u) => u.row.key === row.key);
  if (signal) return { observation: signal.description, action: signal.action };
  const observation = (row.title + " · " + (row.detail || "尚无补充说明")).slice(0, 500);
  if (row.kind === "群作业") return { observation, action: "核实是否完成本次作业，记录学生遇到的具体问题。" };
  if (row.kind === "课堂" && snapshot.missing.some((m) => m.key === row.key))
    return { observation, action: "向任课老师核对本节表现，补充学生独立完成的题目和需复习的内容。" };
  if (row.assessment) return { observation, action: "与任课老师核对试卷，记录具体题号、失分步骤或可迁移的方法。" };
  return {
    observation: observation.slice(0, 380),
    action: "请学生不看笔记独立讲解并完成一道变式，记录所需提示。",
  };
}
