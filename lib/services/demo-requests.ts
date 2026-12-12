import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { demoRequests } from "@/lib/db/schema";
import { logActivity } from "@/lib/queries";

export function createDemoRequest(input: Pick<typeof demoRequests.$inferInsert,
  "requestKey" | "organization" | "contact" | "topic">) {
  getDb().transaction((tx) => {
    const row = tx.insert(demoRequests).values(input).onConflictDoNothing()
      .returning({ id: demoRequests.id }).get();
    if (row) {
      logActivity({ entityType: "demo_request", entityId: row.id, action: "create",
        actor: "官网访客", summary: "收到一条机构演示预约" });
    }
  });
}

export function setRequestHandled(id: number, handled: boolean) {
  getDb().transaction((tx) => {
    const result = tx.update(demoRequests).set({ handled })
      .where(and(eq(demoRequests.id, id), eq(demoRequests.handled, !handled))).run();
    if (result.changes) {
      logActivity({ entityType: "demo_request", entityId: id, action: "update",
        summary: handled ? "演示预约已联系" : "演示预约恢复为待联系" });
    }
  });
}
