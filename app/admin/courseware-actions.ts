"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { deckError, deckSchema } from "@/lib/courseware";
import { ClassroomError } from "@/lib/openmaic";
import { classroom, generateDraft, publishDeck, saveDeck } from "@/lib/services/courseware";

const idSchema = z.number().int().positive();

export async function generateCourseware(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ source: z.string().trim().min(1).max(6000), confirm: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { error: "请确认已脱敏，并输入 1 到 6000 字材料。" };
  try {
    return { deck: await generateDraft(parsed.data.source) };
  } catch (e) {
    return { error: e instanceof ClassroomError ? e.message : "模型未返回有效课件。可按行排版或手动编辑，原内容已保留。" };
  }
}

export async function saveCourseware(input: unknown) {
  await requireAdmin();
  const parsed = z.object({ deck: deckSchema, lessonId: z.number().int().nonnegative().default(0), confirm: z.literal(true) }).safeParse(input);
  if (!parsed.success) return { error: deckError(parsed.error) };
  const id = saveDeck(parsed.data.deck, parsed.data.lessonId);
  if (!id) return { error: "关联课程已删除，请重新选课。" };
  revalidatePath("/", "layout");
  return { id };
}

export async function publishCourseware(input: unknown) {
  await requireAdmin();
  const { id, published } = z.object({ id: idSchema, published: z.boolean(), confirm: z.literal(true) }).parse(input);
  publishDeck(id, published);
  revalidatePath("/", "layout");
}

export async function classroomAction(input: unknown) {
  await requireAdmin();
  const { id, submit } = z.object({ id: idSchema, submit: z.boolean() }).parse(input);
  try {
    const job = await classroom(id, submit);
    if (submit) revalidatePath("/admin/courseware");
    return { job };
  } catch (e) {
    return { error: e instanceof ClassroomError ? e.message : "未取得任务状态，请先在 OpenMAIC 检查任务，避免重复提交。" };
  }
}
