"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth";
import { addWindow, removeWindow, type WindowResult } from "@/lib/availability";

const subject = z.number().int().positive();

export async function teacherAddWindowAction(subjectId: number, formData: FormData): Promise<WindowResult> {
  await requireViewer();
  if (!subject.safeParse(subjectId).success) return { error: "请先选择科目" };
  const result = addWindow(subjectId, formData, "查看链接");
  if (result.ok) revalidatePath("/availability");
  return result;
}

export async function teacherRemoveWindowAction(subjectId: number, id: number): Promise<WindowResult> {
  await requireViewer();
  if (!subject.safeParse(subjectId).success) return { error: "请先选择科目" };
  const result = removeWindow(id, subjectId, "查看链接");
  revalidatePath("/availability");
  return result;
}
