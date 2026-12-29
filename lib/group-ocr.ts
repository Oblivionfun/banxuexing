import { createHash } from "node:crypto";
import { z } from "zod";
import { isDateString, isTimeString, todayKey } from "@/lib/time";

export type GroupTarget = { group: string; teacher: string };
export type LocalTarget = GroupTarget & { scope: "teaching" | "sender"; clock: "mac" | "beijing" };

export function localMessageId(target: GroupTarget, day: string, body: string) {
  // 窗口没有稳定的消息 ID。合并同一天同一人同文的重叠画面和历史补录。
  const key = [day, target.group, target.teacher, body.normalize("NFC")
    .replace(/[：；（），！？]/g, c => c.normalize("NFKC")).replace(/\s+/g, "")];
  return createHash("sha256").update(JSON.stringify(key)).digest("hex");
}

function separatorTime(text?: string | null) {
  if (!text || text.length !== 16) return;
  const [day, time] = text.split(" ");
  if (isDateString(day) && isTimeString(time)) {
    const at = new Date(day + "T" + time + ":00+08:00");
    if (at.getTime() <= Date.now()) return at;
  }
}

const draftSchema = z.object({
  schema_version: z.literal(1),
  matched: z.boolean(),
  draft: z.literal(true),
  messages: z.array(z.object({
    content: z.string().trim().min(1).max(8000),
    name: z.string().min(1),
    name_source: z.enum(["ocr_visible", "ax_row"]),
    time: z.string().nullable().optional(),
    review_required: z.literal(true),
  })).max(300),
});

export function readGroupFrame(raw: unknown, target: GroupTarget, day = todayKey()) {
  const frame = draftSchema.parse(raw);
  if (!frame.matched) return { matched: false, drafts: [] };
  const drafts = frame.messages.filter(m => m.name === target.teacher).map(({ content, time }) => {
    const at = separatorTime(time);
    const id = localMessageId(target, at ? todayKey(at) : day, content);
    return { id, body: content, at };
  });
  return { matched: true, drafts };
}
