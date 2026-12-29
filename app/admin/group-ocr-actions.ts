"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { groupDemo, processFrame, WindowReadError } from "@/lib/services/group-ocr";
import { localReader } from "@/lib/services/local-sync";

export async function scanGroupFrame(form: FormData) {
  await requireAdmin();
  const h = await headers();
  const host = h.get("host");
  const local = localReader();
  const config = local?.target ? { ...local.target, helper: local.helper } : groupDemo();
  const image = form.get("frame");
  const text = form.get("source") === "text";
  const previous = z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(300).safeParse(form.getAll("previous"));
  if (!config || host !== "127.0.0.1:3366" || h.get("origin") !== "http://127.0.0.1:3366" || !previous.success)
    return { error: "请在本机单群站点打开，先绑定群名和昵称。" } as const;
  let png: Buffer | null = null;
  if (text) {
    if (!local || image) return { error: "请在本机选择读取窗口文字。" } as const;
  } else {
    if (!(image instanceof File) || image.type !== "image/png" || !image.size || image.size > 1_500_000)
      return { error: "画面过大或格式异常，请缩小独立群窗口后重试。" } as const;
    png = Buffer.from(await image.arrayBuffer());
  }
  try {
    const result = await processFrame(config, png, previous.data);
    if (result.added) revalidatePath("/admin/inbox");
    return { result } as const;
  } catch (error) {
    return { error: error instanceof WindowReadError ? error.message : "本机识别失败，请检查单群工具并重新启动。" } as const;
  }
}
