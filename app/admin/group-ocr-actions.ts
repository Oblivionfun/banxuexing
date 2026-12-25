"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { groupDemo, processFrame } from "@/lib/services/group-ocr";

export async function scanGroupFrame(form: FormData) {
  await requireAdmin();
  const config = groupDemo();
  const host = (await headers()).get("host");
  const image = form.get("frame");
  const previous = z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(300).safeParse(form.getAll("previous"));
  if (!config || !host || !/^127\.0\.0\.1:\d+$/.test(host) || !(image instanceof File) ||
      image.type !== "image/png" || !image.size || image.size > 1_500_000 || !previous.success) {
    return { error: "请在本机演示站点打开，缩小独立群窗口后重试。" } as const;
  }
  try {
    const result = await processFrame(config, Buffer.from(await image.arrayBuffer()), previous.data);
    if (result.added) revalidatePath("/admin/inbox");
    return { result } as const;
  } catch {
    return { error: "本机文字识别失败，请确认演示工具完整并重新启动。" } as const;
  }
}
