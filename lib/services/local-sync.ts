import "server-only";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { type LocalTarget } from "@/lib/group-ocr";
import { filterTranscript } from "@/lib/local-transcript";
import { getSetting, setSetting } from "@/lib/queries";
import { recordLocalGroup } from "@/lib/services/group-records";

const profileKey = "local_sync_target_v1";
const label = z.string().trim().min(1).max(100).regex(/^[^\p{Cc}\p{Cf}]+$/u);
export const targetSchema = z.object({
  group: label, teacher: label, scope: z.enum(["teaching", "sender"]), clock: z.enum(["mac", "beijing"]),
});

export function localReader() {
  const { BXX_OCR_MODE, BXX_OCR_BIN, SITE_URL, HOSTNAME } = process.env;
  if (BXX_OCR_MODE !== "local" || !BXX_OCR_BIN || !isAbsolute(BXX_OCR_BIN) ||
      HOSTNAME !== "127.0.0.1" || SITE_URL !== "http://127.0.0.1:3366") return null;
  const saved = getSetting(profileKey);
  const target = saved ? targetSchema.parse(JSON.parse(saved)) : null;
  return { target, helper: BXX_OCR_BIN };
}

export function bindLocalTarget(target: LocalTarget) {
  return getDb().transaction(() => {
    if (getSetting(profileKey)) return false;
    setSetting(profileKey, JSON.stringify(target));
    return true;
  });
}

export function importTranscript(target: LocalTarget, text: string) {
  const { messages, skipped } = filterTranscript(text, target.teacher, target.scope);
  if (!messages.length || messages.length > 300) return { error: "请核对发言人、日期和正文，每次补录 1 至 300 条。" };
  return getDb().transaction(() => {
    let added = 0;
    for (const { body, sentAt } of messages.sort((a, b) => a.sentAt - b.sentAt)) {
      const at = new Date(sentAt);
      if (!recordLocalGroup(target, body, at).duplicate) added++;
    }
    return { added, duplicates: messages.length - added, skipped };
  });
}
