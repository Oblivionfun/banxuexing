"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { reconcileLesson } from "@/lib/services/reconcile";

const decision = z.object({
  id: z.number().int().positive(),
  version: z.number().int().nonnegative(),
  status: z.enum(["done", "cancelled"]),
  confirm: z.literal(true),
});

export async function reconcileLessonAction(input: unknown) {
  await requireAdmin();
  const parsed = decision.safeParse(input);
  if (!parsed.success) return { ok: false, message: "请选择并确认这节课的上课情况。" } as const;
  const result = reconcileLesson(parsed.data);
  revalidatePath("/", "layout");
  return result;
}
