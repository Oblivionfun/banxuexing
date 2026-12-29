import { z } from "zod";
import { isDateString, todayKey } from "@/lib/time";
import type { Paper } from "@/lib/exam";

const id = z.number().int().positive();
const change = { id: id.optional(), revision: id.optional(), confirm: z.literal(true) };
const day = z.string().refine(isDateString);
const score = z.number().int().nonnegative();
const base = {
  ...change,
  date: day.refine((d) => d <= todayKey()),
  subjectId: id,
  note: z.string().trim().max(400),
};
export const assessmentInput = z
  .discriminatedUnion("kind", [
    z.object({ ...base, kind: z.literal("exam"), examId: id, scores: z.array(score).length(16) }).strict(),
    z
      .object({
        ...base,
        kind: z.literal("school"),
        title: z.string().trim().min(1).max(80),
        earned: score,
        possible: id.max(2000),
      })
      .strict(),
  ])
  .refine((r) => !!r.id === !!r.revision && (r.kind === "exam" || r.earned <= r.possible));
export type AssessmentInput = z.infer<typeof assessmentInput>;

export const caseInput = z
  .object({
    ...change,
    subjectId: id,
    source: z.string().regex(/^(?:[ALMGR][1-9]\d{0,11})?$/),
    observation: z.string().trim().min(1).max(500),
    action: z.string().trim().min(1).max(400),
    owner: z.string().trim().min(1).max(40),
    due: day,
  })
  .strict()
  .refine((r) => !!r.id === !!r.revision);
export const closeInput = z
  .object({ id, revision: id, confirm: z.literal(true), outcome: z.string().trim().min(1).max(500) })
  .strict();
export type CaseInput = z.infer<typeof caseInput>;
export type CloseInput = z.infer<typeof closeInput>;

export type Mark = { n: number; topic: string; score: number; max: number };
/** 一道综合题按一个题目记分，不能将同一失分算给不同知识点。 */
export function markPaper(paper: Pick<Paper, "questions">, scores: unknown): Mark[] {
  if (!Array.isArray(scores) || scores.length !== paper.questions.length) throw Error("题量与试卷不符");
  return paper.questions.map(({ topic, points }, i) => {
    const value = scores[i];
    if (!Number.isInteger(value) || value < 0 || value > points) throw Error("超出单题分值");
    return { n: i + 1, topic, score: value, max: points };
  });
}
export function focusTopics(marks: Mark[]) {
  const topics = new Map<string, { topic: string; lost: number; numbers: number[] }>();
  for (const m of marks) {
    if (m.score === m.max) continue;
    const value = topics.get(m.topic) ?? { topic: m.topic, lost: 0, numbers: [] };
    value.lost += m.max - m.score;
    value.numbers.push(m.n);
    topics.set(m.topic, value);
  }
  return Array.from(topics.values()).sort((a, b) => b.lost - a.lost);
}
export function scoreChange(current: Mark[], previous: Mark[]) {
  const restored: number[] = [],
    repeated: number[] = [];
  for (const m of current) {
    const before = previous.find((p) => p.n === m.n);
    if (!before || before.score === before.max) continue;
    if (m.score === m.max) restored.push(m.n);
    else repeated.push(m.n);
  }
  return { restored, repeated };
}
export function practiceSource(marks: Mark[], paper: Paper, subject: string) {
  const lost = focusTopics(marks);
  if (!lost.length) return "";
  const lines = lost.map((t) => t.topic + "（原卷第 " + t.numbers.join("、") + " 题）");
  return [
    subject + " · " + paper.title,
    "复练重点按本次失分排序\n" + lines.join("\n"),
    "请围绕上述考点设计变式，保留思路，改变题目条件。综合题需先核实具体失分环节。",
    ...marks.filter((m) => m.score < m.max).map((m) => "参考第 " + m.n + " 题：" + paper.questions[m.n - 1].stem),
  ].join("\n\n");
}
