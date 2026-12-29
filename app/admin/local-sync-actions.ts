"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { bindLocalTarget, importTranscript, localReader, targetSchema } from "@/lib/services/local-sync";

import { setSetting } from "@/lib/queries";

async function onDevice() {
  await requireAdmin();
  const h = await headers();
  return h.get("host") === "127.0.0.1:3366" && h.get("origin") === "http://127.0.0.1:3366" ? localReader() : null;
}

export async function bindLocalGroup(form: FormData) {
  const reader = await onDevice();
  const parsed = targetSchema.safeParse(Object.fromEntries(form));
  if (!reader || reader.target) return "请在本机新建的单群资料库中绑定。";
  if (form.get("consent") !== "on" || !parsed.success) return "请填写完整群名、昵称，并确认已取得授权。";
  if (!bindLocalTarget(parsed.data)) return "本机已绑定其他目标，请刷新。";
  revalidatePath("/admin/inbox");
  return "";
}

export async function importLocalHistory(text: string) {
  const reader = await onDevice();
  if (!reader?.target || !z.string().min(1).max(262144).safeParse(text).success
      || Buffer.byteLength(text) > 262144) return { error: "请在本机补录单群消息，文本应在 256 KiB 以内。" };
  const result = importTranscript(reader.target, text);
  if ("added" in result && result.added) revalidatePath("/admin/inbox");
  return result;
}


export async function setAutoPaused(form: FormData) {
  const reader = await onDevice();
  const mode = z.enum(["1", "0"]).safeParse(form.get("paused"));
  if (!reader?.target || !mode.success) return;
  setSetting("local_auto_paused", mode.data);
  revalidatePath("/admin/inbox");
}
