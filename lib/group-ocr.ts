import { createHash } from "node:crypto";
import { z } from "zod";
import { todayKey } from "@/lib/time";

export type GroupTarget = { group: string; teacher: string };

const draftSchema = z.object({
  schema_version: z.literal(1),
  matched: z.boolean(),
  draft: z.literal(true),
  messages: z.array(z.object({
    content: z.string().trim().min(1).max(8000),
    name: z.string().min(1),
    name_source: z.literal("ocr_visible"),
    review_required: z.literal(true),
  })).max(300),
});

export function readGroupFrame(raw: unknown, target: GroupTarget, day = todayKey()) {
  const frame = draftSchema.parse(raw);
  if (!frame.matched) return { matched: false, drafts: [] };
  const drafts = frame.messages.filter(m => m.name === target.teacher).map(({ content }) => {
    // 可见画面无消息 ID。忽略换行变化，同一天相同文字只入箱一次。
    const key = [day, target.group, target.teacher, content.normalize("NFC").replace(/\s+/g, "")];
    return { id: createHash("sha256").update(JSON.stringify(key)).digest("hex"), body: content };
  });
  return { matched: true, drafts };
}
