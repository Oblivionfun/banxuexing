import "server-only";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { inbox } from "@/lib/db/schema";
import { logActivity } from "@/lib/queries";
import { todayKey } from "@/lib/time";

export const incoming = z.object({
  kind: z.enum(["wechat", "meeting"]),
  body: z.string().trim().min(1).max(8000),
  messageId: z.string().trim().min(1).max(180).optional(),
});

export function receive(input: z.output<typeof incoming>, actor = "工作人员") {
  const { kind, body, messageId } = input;
  const dedup = createHash("sha256").update(JSON.stringify([kind, messageId ? ["id", messageId] :
    [todayKey(), body.replace(/\s+/g, " ")]] )).digest("hex");
  return getDb().transaction(tx => {
    const row = tx.insert(inbox).values({ kind, body, dedup }).onConflictDoNothing()
      .returning({ id: inbox.id }).get();
    if (row) logActivity({ actor, entityId: row.id, entityType: "inbox", action: "create", summary: "收到待确认材料" });
    return { duplicate: !row };
  });
}

export function closeItem(id: number, lessonId = 0) {
  const result = getDb().update(inbox).set({ handled: true, lessonId })
    .where(and(eq(inbox.id, id), eq(inbox.handled, false))).run();
  if (result.changes) logActivity({ entityId: id, entityType: "inbox", action: "update",
    summary: lessonId ? "已确认消息并关联课程" : "已忽略待确认材料" });
}
