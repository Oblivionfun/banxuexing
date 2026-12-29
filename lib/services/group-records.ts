import "server-only";
import { createHash } from "node:crypto";
import { and, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { groupSources, groupEntries, inbox } from "@/lib/db/schema";
import { localMessageId, type LocalTarget } from "@/lib/group-ocr";
import { sortGroupMessage } from "@/lib/group-sort";
import { assignmentDay } from "@/lib/local-transcript";
import { logActivity } from "@/lib/queries";
import { todayKey, isDateString } from "@/lib/time";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const date = z.string().refine(isDateString);
const packet = z.object({
  messageId: digest, channel: digest, recordedAt: z.number().int().positive().max(8640000000000000),
  entries: z.array(z.object({
    kind: z.enum(["assignment", "plan", "feedback", "schedule", "correction", "other"]),
    subject: z.string().max(32), day: date, text: z.string().trim().min(1).max(8000),
    due: z.union([z.literal(""), date]),
  }).strict()).min(1).max(4000),
}).strict();
export type GroupPacket = z.infer<typeof packet>;

// 只自动处理有唯一依据的明确取消，保留被取消项及来源，不能把消息消失当作撤销。
function cancelExactItem(source: GroupPacket, entry: GroupPacket["entries"][number], by: number) {
  if (!entry.subject) return;
  const match = /^.{0,6}作业[：:，, ]*第\s*(\d{1,2})\s*项\s*(?:取消|作废|不用做)[。！!]?$/.exec(entry.text);
  if (!match || !entry.text.startsWith(entry.subject)) return;
  const db = getDb();
  const rows = db.select({ id: groupEntries.id, text: groupEntries.text }).from(groupEntries)
    .innerJoin(groupSources, eq(groupSources.id, groupEntries.sourceId)).where(and(
      eq(groupEntries.day, entry.day), eq(groupSources.channel, source.channel), eq(groupEntries.kind, "assignment"),
      eq(groupEntries.subject, entry.subject), lte(groupSources.recordedAt, source.recordedAt),
    )).all().filter(row => /^(\d{1,2})[.、．)）]/.exec(row.text)?.[1] === match[1]);
  if (rows.length === 1) db.update(groupEntries).set({ cancelledBy: by })
    .where(and(eq(groupEntries.id, rows[0].id), eq(groupEntries.cancelledBy, 0))).run();
}

function record(data: GroupPacket, delivery: "online" | "queued" | "local", original = "") {
  const { entries, ...source } = data;
  return getDb().transaction(tx => {
    const row = tx.insert(groupSources).values({ ...source, original, delivery })
      .onConflictDoNothing({ target: groupSources.messageId }).returning({ id: groupSources.id }).get();
    if (!row) return { duplicate: true, added: 0 };
    for (const entry of entries) {
      tx.insert(groupEntries).values({ ...entry, sourceId: row.id }).run();
      if (entry.kind === "correction") cancelExactItem(data, entry, row.id);
    }
    logActivity({ action: "create", entityType: "group", entityId: row.id,
      actor: "单群自动同步", summary: "群消息已自动归档，共 " + entries.length + " 项" });
    return { duplicate: false, added: entries.length };
  });
}

/** 仅供获授权的本机单群采集和补录使用，教学内容才进入自动投递队列。 */
export function recordLocalGroup(target: LocalTarget, body: string, at = new Date()) {
  const day = todayKey(at);
  const entries = sortGroupMessage(body, day);
  const messageId = localMessageId(target, assignmentDay(body) ?? day, body);
  const channel = createHash("sha256").update(JSON.stringify([target.group, target.teacher])).digest("hex");
  const data = packet.parse({ messageId, channel, recordedAt: at.getTime(), entries });
  const send = process.env.BXX_AUTO_REMOTE === "1" && entries.some(e => e.kind !== "other");
  return record(data, send ? "queued" : "local", body);
}

/** 升级旧本机库时仅接管当前绑定可验证的未处理记录。已忽略、已投递或普通导入均保持原状。 */
export function migrateLocalGroup(target: LocalTarget) {
  return getDb().transaction(tx => {
    let converted = 0;
    const rows = tx.select().from(inbox).where(and(eq(inbox.handled, false), eq(inbox.kind, "wechat")))
      .orderBy(inbox.id).all();
    for (const row of rows) {
      if (row.dedup !== "local-" + localMessageId(target, todayKey(row.createdAt), row.body)) continue;
      recordLocalGroup(target, row.body, row.createdAt);
      tx.update(inbox).set({ handled: true }).where(eq(inbox.id, row.id)).run();
      converted++;
    }
    return converted;
  });
}

/** 只通过服务器本地接收脚本调用。线上从不接收整屏、发言人字段、未分类项或原始整段。 */
export function recordDeliveredGroup(raw: unknown) {
  const data = packet.parse(raw);
  if (data.entries.some(e => e.kind === "other")) throw new Error("未分类项仅保留在本机");
  return { ...record(data, "online"), messageId: data.messageId };
}
