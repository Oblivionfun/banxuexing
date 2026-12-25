import "server-only";
import { createHash } from "node:crypto";
import { and, eq, ne, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { inbox } from "@/lib/db/schema";
import { logActivity } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { archiveEvent, type ArchiveScope } from "@/lib/wecom-archive";

export const incoming = z.object({
  kind: z.enum(["wechat", "meeting"]),
  body: z.string().trim().min(1).max(8000),
  messageId: z.string().trim().min(1).max(180).optional(),
});

export function receive(input: z.output<typeof incoming>, actor = "工作人员") {
  const { kind, body, messageId } = input;
  const dedup = createHash("sha256").update(JSON.stringify([kind, messageId ? ["id", messageId] :
    [todayKey(), body.replace(/\s+/g, " ")]] )).digest("hex");
  return insertItem({ kind, body, dedup }, actor);
}

function insertItem(item: typeof inbox.$inferInsert, actor: string) {
  return getDb().transaction(tx => {
    const row = tx.insert(inbox).values(item).onConflictDoNothing()
      .returning({ id: inbox.id }).get();
    if (row) logActivity({ actor, entityId: row.id, entityType: "inbox", action: "create", summary: "收到待确认材料" });
    return { duplicate: !row };
  });
}

// 仅给受信的采集端使用，不开放网页或 MCP 参数。
export function receiveArchive(raw: unknown, scope: ArchiveScope) {
  const event = archiveEvent(raw, scope);
  if (event.kind === "skip") return event.reason;
  const actor = "企业微信存档";
  const item = { kind: "wechat", dedup: event.dedup, createdAt: event.at };
  if (event.kind === "text") {
    return insertItem({ ...item, body: event.body }, actor).duplicate ? "duplicate" : "pending";
  }

  // 先收到撤回也要占住去重键。保留已确认的课程关联，不自动改课。
  const body = "原消息已撤回";
  return getDb().transaction(tx => {
    const row = tx.insert(inbox).values({ ...item, body, handled: true })
      .onConflictDoUpdate({
        target: inbox.dedup,
        set: { body, handled: true },
        setWhere: or(eq(inbox.handled, false), ne(inbox.body, body)),
      }).returning({ id: inbox.id, lessonId: inbox.lessonId }).get();
    if (!row) return "duplicate";
    logActivity({ actor, entityId: row.id, entityType: "inbox", action: "update",
      summary: row.lessonId ? "企微原消息已撤回，请复核关联课程" : "企微原消息已撤回" });
    return "recalled";
  });
}

export function closeItem(id: number, lessonId = 0) {
  const result = getDb().update(inbox).set({ handled: true, lessonId })
    .where(and(eq(inbox.id, id), eq(inbox.handled, false))).run();
  if (result.changes) logActivity({ entityId: id, entityType: "inbox", action: "update",
    summary: lessonId ? "已确认消息并关联课程" : "已忽略待确认材料" });
}
