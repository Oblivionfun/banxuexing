import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { lessons } from "@/lib/db/schema";
import { hasNotes, lessonWork } from "@/lib/lesson";
import { getLesson, logActivity } from "@/lib/queries";
import { nowTimeKey, todayKey } from "@/lib/time";

type Decision = { id: number; version: number; status: "done" | "cancelled" };

export function reconcileLesson({ id, version, status }: Decision) {
  const stamp = new Date();
  return getDb().transaction(tx => {
    const row = getLesson(id)?.lesson;
    if (!row || row.updatedAt.getTime() !== version || lessonWork(row, todayKey(stamp), nowTimeKey(stamp)) !== "verify") {
      return { ok: false, message: "课程已变更或尚未结束，请刷新后重新核实。" } as const;
    }
    const update = tx.update(lessons).set({ status }).where(and(
      eq(lessons.id, id), isNull(lessons.deletedAt), eq(lessons.status, "planned"), eq(lessons.updatedAt, row.updatedAt),
    )).run();
    if (update.changes !== 1) return { ok: false, message: "课程已变更，请刷新后重新核实。" } as const;
    const label = status === "cancelled" ? "已取消" : hasNotes(row) ? "已上课，纪要已写" : "已上课，待补纪要";
    const message = `${row.date} ${row.startTime} ${row.subject.name} · ${label}`;
    logActivity({ action: "lesson.reconcile", entityType: "lesson", entityId: id, summary: "核实课程 · " + message });
    return { ok: true, message } as const;
  }, { behavior: "immediate" });
}
