import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, getSqlite } from "@/lib/db";
import { lessons } from "@/lib/db/schema";
import { getLesson, listActivity, listSubjects } from "@/lib/queries";
import { reconcileLesson } from "@/lib/services/reconcile";

const dir = mkdtempSync(join(tmpdir(), "bxx-reconcile-"));
beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
});
afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

function add(date = "2024-01-01") {
  const row = getDb().insert(lessons).values({
    studentId: 1, subjectId: listSubjects()[0].id, date, startTime: "16:00", endTime: "17:00",
    status: "planned", planPrep: "示例课前计划", updatedAt: new Date("2024-01-01"),
  }).returning().get();
  return { id: row.id, version: row.updatedAt.getTime() };
}

it("核实仅更新状态，重复提交拒绝，不编造纪要、推送或清空准备", () => {
  const row = add();
  expect(reconcileLesson({ ...row, status: "done" }).ok).toBe(true);
  expect(reconcileLesson({ ...row, status: "cancelled" }).ok).toBe(false);
  expect(getLesson(row.id)?.lesson).toMatchObject({
    status: "done", planPrep: "示例课前计划", homework: "", summaryMd: "", notifiedAt: null,
  });
  expect(listActivity().filter(entry => entry.entityId === String(row.id))).toHaveLength(1);
});

it("未来排课、已删除和过期编辑都不能由旧待办核实", () => {
  expect(reconcileLesson({ ...add("2099-01-01"), status: "done" }).ok).toBe(false);
  const stale = add();
  getDb().update(lessons).set({ topic: "已修改" }).where(eq(lessons.id, stale.id)).run();
  expect(reconcileLesson({ ...stale, status: "done" }).ok).toBe(false);
  const gone = add();
  getDb().update(lessons).set({ deletedAt: new Date() }).where(eq(lessons.id, gone.id)).run();
  expect(reconcileLesson({ ...gone, status: "done" }).ok).toBe(false);
  const cancelled = add();
  expect(reconcileLesson({ ...cancelled, status: "cancelled" }).ok).toBe(true);
  expect(getLesson(cancelled.id)?.lesson.status).toBe("cancelled");
});
