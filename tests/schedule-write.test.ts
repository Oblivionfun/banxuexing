import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { addWindow, removeWindow } from "@/lib/availability";
import { getDb, getSqlite, STUDENT_ID } from "@/lib/db";
import { availability, lessons } from "@/lib/db/schema";
import { listAvailability, listLessonsBetween } from "@/lib/queries";
import { applyScheduleSlots, copyScheduleWeek, proposeScheduleForWeek } from "@/lib/services/schedule";

const dir = mkdtempSync(join(tmpdir(), "bxx-scheduling-"));
const week = "2031-12-29";
const slot = { date: "2031-12-31", subjectId: 1, startTime: "09:00", endTime: "10:30" };

beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
});
beforeEach(() => {
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
  getDb().delete(lessons).run();
  getDb().delete(availability).where(eq(availability.ownerType, "subject")).run();
});
afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

function available(id: number, weekday = "3") {
  const data = new FormData();
  data.set("weekday", weekday);
  data.set("startTime", "09:00");
  data.set("endTime", "12:00");
  return addWindow(id, data);
}

it("即时填写、删除和恢复都绑定科目，不能删除其他科目和学生的时段", () => {
  expect(available(1)).toEqual({ ok: true });
  expect(available(1).error).toContain("重叠");
  const windows = listAvailability();
  const own = windows.find((row) => row.subjectId === 1)!;
  const student = windows.find((row) => row.ownerType === "student")!;
  expect(removeWindow(student.id, 1).error).toBeTruthy();
  expect(removeWindow(own.id, 2).error).toBeTruthy();
  expect(removeWindow(own.id, 1)).toEqual({ ok: true });
  expect(removeWindow(own.id, 1).error).toBeTruthy();
  expect(available(1)).toEqual({ ok: true });
  expect(listAvailability()).toHaveLength(windows.length);
});

it("迟到的冲突只跳过该节，已加入的课在下次计算时不会重复", () => {
  available(1);
  available(2, "4");
  const proposal = proposeScheduleForWeek(week);
  expect(proposal.slots).toHaveLength(2);
  const slots = proposal.slots.map(({ date, startTime, endTime, subjectId }) => ({ date, startTime, endTime, subjectId }));
  applyScheduleSlots([{ ...slot, subjectId: 3, startTime: "10:00", endTime: "11:00" }]);
  const written = applyScheduleSlots(slots, { proposalWeek: week });
  expect(written.created).toBe(1);
  expect(written.skipped).toMatchObject([{ subjectId: 1, reason: "conflict" }]);
  const retry = proposeScheduleForWeek(week);
  expect(retry.slots.some((row) => row.subjectId === 2)).toBe(false);
  expect(retry.unmet.some((row) => row.subjectId === 2)).toBe(false);
  expect(listLessonsBetween(week, "2032-01-04")).toHaveLength(2);
});

it("建议不能跨周写入，老师撤回时段后也不能采用过期建议", () => {
  available(1);
  const row = listAvailability().find((item) => item.subjectId === 1)!;
  removeWindow(row.id, 1);
  expect(() => applyScheduleSlots([slot], { proposalWeek: "2032-01-05" })).toThrow("目标周");
  const outcome = applyScheduleSlots([slot], { proposalWeek: week });
  expect(outcome.skipped).toMatchObject([{ reason: "availability" }]);
  expect(outcome.created).toBe(0);
});

it("整周复制跳过目标冲突和同批次重叠，保留已取消或回收站时段的可用性", () => {
  const first = { ...slot, studentId: STUDENT_ID };
  const second = { ...first, date: "2032-01-01" };
  const third = { ...first, date: "2032-01-02" };
  const to = "2032-01-05";
  getDb().insert(lessons).values([
    first, second, third,
    { ...second, subjectId: 3, startTime: "09:30", endTime: "10:00" },
    { ...first, date: "2032-01-07", subjectId: 2, startTime: "10:00", endTime: "11:00" },
    { ...first, date: "2032-01-08", status: "cancelled" },
    { ...first, date: "2032-01-09", deletedAt: new Date() },
    { ...first, date: "2032-01-03", status: "cancelled" },
  ]).run();
  const result = copyScheduleWeek(week, to);
  expect(result).toMatchObject({ created: 2, skipped: [{ reason: "conflict" }, { reason: "conflict" }] });
  expect(copyScheduleWeek(week, to)).toMatchObject({ created: 0 });
  expect(listLessonsBetween(to, "2032-01-11").filter((row) => row.status !== "cancelled")).toHaveLength(3);
});
