import { z } from "zod";
import { prepareSource } from "@/lib/courseware";

/** 档案带入、粘贴和识别稿走同一套文字清理。调用者仍需核对校名等自由文本。 */
export function cleanStudyText(body: string, names: string[]) {
  const redacted = [...names];
  const text = body.replace(
    /(?:课上课情况|上课情况|学生姓名|学员姓名|学生昵称|姓名|家长电话)[ \t]*[:：][ \t]*([^\n\r]*)/g,
    (_, value: string) => {
      const candidate = value.trim().split(/[\s,，。！!]/)[0];
      if (candidate && candidate.length >= 2 && candidate.length <= 12) redacted.push(candidate);
      return "";
    },
  );
  return prepareSource(text, redacted).trim();
}

const short = z.string().trim().min(1);
export const levelSchema = z.enum(["基础", "提高"]);
export const questionSchema = z
  .object({
    kind: z.enum(["choice", "blank", "long"]),
    topic: short.max(48),
    stem: short.max(850),
    options: z.array(short.max(180)).max(4),
    answer: short.max(420),
    solution: short.max(1200),
    points: z.number().int().positive().max(100),
  })
  .superRefine((q, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (q.kind === "choice") {
      if (
        q.options.length !== 4 ||
        new Set(q.options.map((o) => o.normalize("NFKC").replace(/[\s$]/g, ""))).size !== 4
      )
        issue("单选题必须有四个不同选项");
      if (!/^[ABCD]$/.test(q.answer)) issue("请用 A 到 D 中的一个字母作答");
    } else if (q.options.length) issue("非选择题不能附带选项");
  });
export type ExamQuestion = z.infer<typeof questionSchema>;
export const examSchema = z
  .object({
    title: short.max(80),
    scope: short.max(280),
    minutes: z.number().int().min(5).max(180),
    level: levelSchema,
    engine: z.enum(["vector", "ai", "guided"]),
    questions: z.array(questionSchema).min(1).max(24),
  })
  .superRefine((paper, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const norm = paper.questions.map((q) => q.stem.normalize("NFKC").replace(/\s/g, ""));
    if (new Set(norm).size !== norm.length) fail("题干重复");
    if (paper.questions.reduce((s, q) => s + q.points, 0) !== 100) fail("总分必须等于 100");
    if (
      paper.questions.length !== 16 ||
      paper.questions.some(
        (q, i) => q.kind !== (i < 8 ? "choice" : i < 12 ? "blank" : "long") || q.points !== (i < 12 ? 5 : 10),
      )
    )
      fail("卷型需要八道单选、四道填空和四道解答");
  });
export type Exam = z.infer<typeof examSchema>;
export type Paper = Omit<Exam, "questions"> & {
  questions: (Omit<ExamQuestion, "answer" | "solution"> & Partial<Pick<ExamQuestion, "answer" | "solution">>)[];
};
export const vectorTopics = ["线性运算", "向量相等", "模长", "共线", "中点与定比分点", "平行四边形"] as const;
export const sampleNotes = [
  "12 月 25 日 · 平面向量的线性运算与基底。能够独立用已知向量表示未知向量。",
  "12 月 28 日 · 已学坐标加减、数乘与模长。练习中出现三等分点、平行四边形、向量相等、含参共线与方向判断。",
  "课堂笔记 · 从坐标差到模长，从中点到定比分点。限于坐标法，不考数量积、夹角、投影及后续复习内容。",
].join("\n");
export function vectorFocus(text: string) {
  const clues = [
    /线性|数乘|加减|基底/,
    /相等|坐标差|相同向量/,
    /距离|模长|模的|向量的模|长度/,
    /共线|平行条件|方向相同|同向/,
    /中点|分点|等分|定比|对称点/,
    /平行四边形|对角线/,
  ];
  return vectorTopics.filter((_, i) => clues[i].test(text));
}
export const diagramSchema = z
  .object({
    a: z.tuple([z.number().int().min(-8).max(8), z.number().int().min(-8).max(8)]),
    b: z.tuple([z.number().int().min(-8).max(8), z.number().int().min(-8).max(8)]),
    mode: z.enum(["length", "division", "sum"]),
    parts: z.number().int().min(2).max(10).optional(),
    step: z.number().int().positive().optional(),
  })
  .refine(
    (d) =>
      (d.parts === undefined && d.step === undefined) ||
      (d.mode === "division" && d.parts !== undefined && d.step !== undefined && d.step < d.parts),
  );
export const explanationSchema = z.object({
  title: short.max(80),
  problem: short.max(800),
  steps: z
    .array(z.object({ label: short.max(60), body: short.max(480) }))
    .min(2)
    .max(6),
  result: short.max(320),
  diagram: diagramSchema.nullable(),
});
export type Explanation = z.infer<typeof explanationSchema>;
export type Diagram = z.infer<typeof diagramSchema>;
export const assignmentSchema = z
  .object({
    source: short.max(12000),
    emphasis: short.max(240).optional(),
    level: levelSchema,
    mode: z.enum(["guided", "ai", "explain", "vision"]),
    confirm: z.literal(true),
    image: z
      .string()
      .max(1300000)
      .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/)
      .optional(),
  })
  .refine((x) => x.mode === "ai" || !x.emphasis)
  .refine((x) => (x.mode === "vision" ? !!x.image : !x.image));
export type ExamRequest = z.infer<typeof assignmentSchema>;
export const variantSchema = z.object({
  source: short.max(1024),
  level: levelSchema,
  kind: z.enum(["choice", "blank", "long"]),
  confirm: z.literal(true),
});
export type VariantRequest = z.infer<typeof variantSchema>;

export const accessSchema = z.enum(["private", "questions", "solutions"]);
export type ExamAccess = z.infer<typeof accessSchema>;
export const accessNames: Record<ExamAccess, string> = {
  private: "仅教务",
  questions: "已发试题",
  solutions: "已发试题和解析",
};
export function studentPaper(exam: Exam, access: ExamAccess): Paper | null {
  if (access === "private") return null;
  if (access === "solutions") return exam;
  return {
    ...exam,
    questions: exam.questions.map(({ kind, topic, stem, points, options }) => ({
      kind,
      topic,
      stem,
      points,
      options,
    })),
  };
}
export function readingSections(text: string) {
  return text
    .split(/(\$[^$\n]+\$)/g)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("$") && part.endsWith("$") && part.length > 2
        ? { math: true, value: part.slice(1, -1) }
        : { math: false, value: part },
    );
}
export function parseCoordinates(text: string): Diagram | null {
  const values = Array.from(text.matchAll(/[(（]\s*([+-]?\d+)\s*[,，]\s*([+-]?\d+)\s*[)）]/g));
  if (values.length !== 2) return null;
  const [a, b] = values.map((m) => [Number(m[1]), Number(m[2])]);
  const compact = text.replaceAll(/\s/g, "").toUpperCase();
  const equal = compact.match(/AP=(\d+)PB/);
  const ratio = compact.match(/AP[:：∶/]PB=(\d+)[:：∶/](\d+)/);
  const fractional = compact.match(/AP=(\d+)\/(\d+)AB/);
  if (ratio || equal || fractional) {
    const step = Number((ratio ?? equal ?? fractional)![1]);
    const parts = fractional ? Number(fractional[2]) : step + Number(ratio?.[2] ?? 1);
    return diagramSchema.safeParse({ a, b, mode: "division", step, parts }).data ?? null;
  }
  const split = compact.match(/([二三四五六七八九十]|\d+)等分/);
  if (split) {
    const parts = Number(split[1]) || "〇一二三四五六七八九十".indexOf(split[1]);
    return diagramSchema.safeParse({ a, b, mode: "division", step: 1, parts }).data ?? null;
  }
  const mode = /分点|中点|等分/.test(text) ? "division" : /相加|向量和|平行四边形/.test(text) ? "sum" : "length";
  return diagramSchema.safeParse({ a, b, mode }).data ?? null;
}
