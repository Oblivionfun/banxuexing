import { z } from "zod";
import type { Evidence, StudySubject } from "@/lib/insights";

export type Excerpt = { key: string; day: string; subjectId: number; subject: string; type: string; text: string };
/** 明确挑选可发送字段，不包含教务备注、回访、附件、链接、姓名及原始群消息。 */
export function approvedExcerpts(
  rows: Evidence[],
  subjects: StudySubject[],
  clean: (text: string) => string,
): Excerpt[] {
  return rows.flatMap((row) => {
    if (!row.subjectId || row.kind === "群作业" || (!row.detail && row.kind !== "课堂")) return [];
    const subject = subjects.find((s) => s.id === row.subjectId);
    if (!subject) return [];
    const text = clean([row.title, row.detail].filter(Boolean).join("\n"))
      .replaceAll(/\s+/g, " ")
      .trim()
      .slice(0, 420);
    if (text.length < 4) return [];
    return [
      { key: row.key, day: row.date, subjectId: subject.id, subject: clean(subject.name), type: row.kind, text },
    ];
  });
}
export const briefModes = ["本期变化", "失分与复练", "下节课安排"] as const;
const ref = z.number().int().min(1).max(12);
const sentence = z
  .string()
  .trim()
  .min(2)
  .max(180)
  .refine((s) => !/(?:https?:\/\/|[\w.+-]+@[\w.-]+\.\w+|1[3-9]\d{9})/i.test(s));
const findingSchema = z.object({
  findings: z
    .array(z.object({ ref, question: sentence.refine((s) => /[?？]$/.test(s)) }))
    .min(1)
    .max(3),
});
const adviceSchema = z.object({ plans: z.array(z.object({ ref, action: sentence, check: sentence })).max(3) });
export function checkFindings(input: unknown, excerpts: Excerpt[]) {
  const seen = new Set<number>();
  const { findings } = findingSchema.parse(input);
  for (const f of findings) {
    if (seen.has(f.ref) || !excerpts[f.ref - 1]) throw Error("citation");
    seen.add(f.ref);
  }
  return findings;
}
export function checkPlans(input: unknown, findings: ReturnType<typeof checkFindings>, excerpts: Excerpt[]) {
  const { plans } = adviceSchema.parse(input);
  if (!plans.length) throw Error("insufficient");
  const used = new Set<number>();
  return plans.map((p) => {
    const f = findings.find((x) => x.ref === p.ref);
    if (!f || used.has(p.ref)) throw Error("citation");
    used.add(p.ref);
    return {
      key: excerpts[p.ref - 1].key,
      quote: excerpts[p.ref - 1].text,
      question: f.question,
      action: p.action,
      check: p.check,
    };
  });
}
export type Advice = ReturnType<typeof checkPlans>[number];
