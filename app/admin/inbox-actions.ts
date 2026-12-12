"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { closeItem, incoming, receive } from "@/lib/services/inbox";

export async function enqueue(_state: string, form: FormData) {
  await requireAdmin();
  const parsed = incoming.safeParse({ body: form.get("body"), kind: form.get("kind") });
  if (!parsed.success) return "请输入 1 到 8000 字的原文。";
  const { duplicate } = receive(parsed.data);
  revalidatePath("/admin", "layout");
  return duplicate ? "该材料今天已收到，未重复添加。" : "已加入待确认箱。";
}

export async function dismiss(id: number) {
  await requireAdmin();
  closeItem(z.number().int().positive().parse(id));
  revalidatePath("/admin", "layout");
}
