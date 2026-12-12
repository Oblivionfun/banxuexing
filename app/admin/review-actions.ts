"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { reviewSchema } from "@/lib/study";
import { recordReview } from "@/lib/services/reviews";

export async function addReview(_state: string, form: FormData) {
  await requireAdmin();
  const parsed = reviewSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || !recordReview(parsed.data)) return "请核对日期、题目和发布状态后重新提交。";
  revalidatePath("/", "layout");
  return "已记录，学习档案已同步。";
}
