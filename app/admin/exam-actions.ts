"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { accessSchema, assignmentSchema, examSchema, variantSchema } from "@/lib/exam";
import { formulaError } from "@/lib/exam-math";
import { changeExamAccess, cleanText, collectSources, saveExam } from "@/lib/services/exam";
import { generateExamDraft, generateQuestionVariant } from "@/lib/services/exam-ai";

export async function readExamMaterials(input: unknown) {
  await requireAdmin();
  const parsed = z
    .array(z.string().regex(/^[MLG][1-9]\d{0,8}$/))
    .min(1)
    .max(12)
    .safeParse(input);
  if (!parsed.success) return { error: "每次请选 1 至 12 份材料。" };
  const result = collectSources(parsed.data);
  return result ? { result } : { error: "有材料不可用，请刷新后重新选择。" };
}

export async function requestExamDraft(input: unknown) {
  await requireAdmin();
  const parsed = assignmentSchema.safeParse(input);
  if (!parsed.success) return { error: "请核对脱敏材料、图片大小和发送授权。" };
  try {
    const clean = cleanText();
    const source = clean(parsed.data.source);
    const emphasis = parsed.data.emphasis && clean(parsed.data.emphasis);
    if (parsed.data.emphasis && !emphasis) return { error: "请检查命题要求，移除个人信息后再试。" };
    if (!source || source.length > 12000) return { error: "脱敏后材料为空或超过字数限制，请检查后重试。" };
    return { draft: await generateExamDraft({ ...parsed.data, source, emphasis }) };
  } catch (e) {
    return {
      error:
        e instanceof Error && e.message === "limit"
          ? "请求较多，请一分钟后再试。"
          : "模型未返回可用结果，请核对模型配置、材料或公式后再试。当前内容已保留。",
    };
  }
}

export async function requestQuestionVariant(input: unknown) {
  await requireAdmin();
  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) return { error: "请核对原题内容和发送授权。" };
  try {
    const source = cleanText()(parsed.data.source);
    if (!source) return { error: "脱敏后没有题目内容。" };
    return { question: await generateQuestionVariant({ ...parsed.data, source }) };
  } catch (e) {
    return {
      error: e instanceof Error && e.message === "limit"
        ? "请求较多，请一分钟后再试。"
        : "未生成可用的变式，已保留原题。请稍后重试。",
    };
  }
}

export async function confirmExam(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ paper: examSchema, confirm: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { error: "请检查每题的题干、四个不同选项、答案和解析，并确认已核对。" };
  const error = formulaError(parsed.data.paper);
  if (error) return { error };
  const id = saveExam(parsed.data.paper);
  revalidatePath("/admin/exams");
  return { id };
}

export async function publishExam(input: unknown) {
  await requireAdmin();
  const { id, from, to } = z
    .object({ id: z.number().int().positive(), from: accessSchema, to: accessSchema, confirm: z.literal(true) })
    .parse(input);
  if (!changeExamAccess(id, from, to)) throw Error("发布状态已变化，请刷新后再试。");
  revalidatePath("/", "layout");
}
