import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { applyGroupMessageAction, lessonCandidatesAction } from "@/app/admin/import-actions";
import { getDb, getSqlite, STUDENT_ID } from "@/lib/db";
import { lessons } from "@/lib/db/schema";
import { getLesson, getSubjectById, listInbox, listSubjects } from "@/lib/queries";
import { closeItem, receive } from "@/lib/services/inbox";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => {}) }));

const dir = mkdtempSync(join(tmpdir(), "bxx-feedback-"));
const draft = {
  subjectId: 1, lessonId: 1, kind: "notes", date: "2031-05-06", startTime: "18:00", endTime: "19:30",
  topic: "", planMd: "", planPrep: "", summary: "新纪要", homework: "", prep: "", teacherName: "示例老师",
} as const;

beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
  expect(listSubjects()[0].id).toBe(draft.subjectId);
  getDb().insert(lessons).values({
    studentId: STUDENT_ID, subjectId: draft.subjectId, id: draft.lessonId, date: draft.date,
    startTime: draft.startTime, endTime: draft.endTime, summaryMd: "原纪要",
  }).run();
});

afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it("版本变化或未明确覆盖时保留旧纪要，勾选变更老师前不改动该科目", async () => {
  const [{ version }] = await lessonCandidatesAction(draft.subjectId, draft.date);
  const before = getSubjectById(draft.subjectId)?.teacherName;
  await expect(applyGroupMessageAction({ ...draft, version: version - 1, overwrite: true }))
    .resolves.toMatchObject({ ok: false, error: expect.stringContaining("已有更新") });
  await expect(applyGroupMessageAction({ ...draft, version }))
    .resolves.toMatchObject({ ok: false, error: expect.stringContaining("确认是否覆盖") });
  await expect(applyGroupMessageAction({ ...draft, version, overwrite: true, updateTeacher: true, previousTeacher: "过期称呼" }))
    .resolves.toMatchObject({ ok: false, error: expect.stringContaining("老师已变更") });
  expect(getLesson(draft.lessonId)?.lesson.summaryMd).toBe("原纪要");

  await expect(applyGroupMessageAction({ ...draft, version, overwrite: true })).resolves.toMatchObject({ ok: true });
  expect(getLesson(draft.lessonId)?.lesson.summaryMd).toBe("新纪要");
  expect(getSubjectById(draft.subjectId)?.teacherName).toBe(before);
});

it("已忽略、已关联和缺失的材料分别提示，避免多窗口重复写入", async () => {
  receive({ kind: "wechat", body: "示例一" });
  receive({ kind: "meeting", body: "示例二" });
  const [ignored, linked] = listInbox();
  closeItem(ignored.id);
  closeItem(linked.id, draft.lessonId);
  for (const [itemId, message] of [[ignored.id, "已忽略"], [linked.id, "已写入并关联课程"], [999, "找不到"]] as const) {
    await expect(applyGroupMessageAction({ ...draft, lessonId: null, itemId }))
      .resolves.toMatchObject({ ok: false, error: expect.stringContaining(message) });
  }
  expect(getDb().select().from(lessons).all()).toHaveLength(1);
});
