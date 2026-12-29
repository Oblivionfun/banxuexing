import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { updateTeacherAction } from "@/app/admin/teacher-actions";
import { requireAdmin } from "@/lib/auth";
import { getSqlite } from "@/lib/db";
import { getTeacherRecord, listActivity, listPublishedTeachers, listSubjects, listTeacherRecords } from "@/lib/queries";
import { changeTeacher } from "@/lib/services/teachers";
import { sharedProfile, teacherChange, teacherFilter, teacherStatus } from "@/lib/teacher-directory";

vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const dir = mkdtempSync(join(tmpdir(), "bxx-teachers-"));
const example = "【示例标题】\n📚 教学经历\n▪ 姓名：示例全名\n▪ 现住址：示例小区\n▪ 学科：数学\n▪ 特点：通过图像解释函数";
const create = {
  id: randomUUID(), revision: 0, action: "save", name: "示例老师",
  kind: "tutor", subjects: [1, 2], raw: example,
} as const;

beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("BXX_OCR_MODE", "sample");
  vi.stubEnv("NODE_ENV", "test");
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
});

afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it("原件标题、姓名住址、联系方式和空字段不展示，保留专业内容", () => {
  const safe = sharedProfile(example + "\n▪ 电话：１３８－００００－００００\n▪ 爱好：\n▪ 通讯：hidden@example.invalid");
  expect(safe.hidden).toBe(true);
  expect(safe.profile.title).toBe("");
  expect(safe.profile.sections[0].groups[0].items).toEqual([
    { label: "学科", value: "数学" }, { label: "特点", value: "通过图像解释函数" },
  ]);
  const plain = sharedProfile("授课方法\n微信号 hidden\n用数轴讲解实数\n138 0000 0000");
  expect(plain.profile.sections[0].text).toBe("授课方法\n用数轴讲解实数");
  expect(sharedProfile("姓名：\n示例全名\n用数轴讲解实数").profile.sections[0].text).toBe("用数轴讲解实数");
  expect(sharedProfile("📚 教学经历\n▪ 姓名：示例全名").profile.sections).toEqual([]);
});

it("只接受明确的角色、合法称呼和不重复的科目，不允许保存时夹带发布", () => {
  expect(teacherFilter("staff")).toBe("staff");
  expect(teacherFilter("other")).toBeUndefined();
  for (const change of [
    { subjects: [] }, { subjects: [1, 1] }, { subjects: [0] }, { kind: "not-valid" },
    { name: "微信 1234567" }, { raw: " " }, { raw: "内容\0" }, { published: true }, { raw: "字".repeat(10001) },
  ]) expect(teacherChange.safeParse({ ...create, ...change }).success).toBe(false);
});

it("草稿、发布快照、再次编辑与撤回互不串写，科目旧资料不变", async () => {
  const initial = listSubjects();
  expect(changeTeacher(teacherChange.parse(create)).error).toBe("");
  const first = getTeacherRecord(create.id)!;
  expect(teacherStatus(first)).toBe("仅教务可见");
  expect(first.draft.raw).toBe(example);
  expect(listPublishedTeachers(initial)).toEqual([]);
  const publish = { id: create.id, revision: first.revision, action: "publish" };
  expect(await updateTeacherAction(publish)).toHaveProperty("form");
  expect(await updateTeacherAction({ ...publish, confirm: false })).toHaveProperty("form");
  expect(listPublishedTeachers(initial)).toEqual([]);
  expect(await updateTeacherAction({ ...publish, confirm: true })).toEqual({});
  const publicRows = listPublishedTeachers(initial);
  expect(publicRows).toHaveLength(1);
  expect(publicRows[0]).toMatchObject({ kind: "tutor", subjects: [1, 2], name: create.name });
  expect(JSON.stringify(publicRows)).not.toMatch(/示例全名|示例小区|示例标题|raw|draft/);
  expect(listPublishedTeachers([{ id: 2 }])[0].subjects).toEqual([2]);
  expect(listPublishedTeachers([{ id: 3 }])).toEqual([]);
  expect(await updateTeacherAction({ ...create, revision: first.revision })).toHaveProperty("form");
  expect(await updateTeacherAction({ ...create, revision: 2, kind: "staff", subjects: [3], raw: "新稿英语示例" })).toEqual({});
  expect(teacherStatus(getTeacherRecord(create.id)!)).toBe("新版待发布");
  expect(listPublishedTeachers(initial)).toEqual(publicRows);
  expect(await updateTeacherAction({ ...publish, confirm: true, revision: 3 })).toEqual({});
  expect(listPublishedTeachers(initial)[0]).toMatchObject({ kind: "staff", subjects: [3] });
  expect(await updateTeacherAction({ id: create.id, revision: 4, action: "withdraw" })).toEqual({});
  expect(listPublishedTeachers(initial)).toEqual([]);
  expect(getTeacherRecord(create.id)!.draft.raw).toBe("新稿英语示例");
  expect(listSubjects()).toEqual(initial);
  expect(JSON.stringify(listActivity())).not.toMatch(/示例全名|示例小区|示例标题|示例老师|新稿英语示例/);
});

it("拒绝未知科目，纯隐私文稿不能发布，不同编号的同称呼老师独立", async () => {
  const id = randomUUID();
  const unknown = { ...create, id, subjects: [99999] };
  expect(await updateTeacherAction(unknown)).toHaveProperty("form");
  expect(getTeacherRecord(id)).toBeUndefined();
  changeTeacher(teacherChange.parse({ ...create, id, raw: "▪ 姓名：示例全名" }));
  expect(await updateTeacherAction({ id, revision: 1, action: "publish", confirm: true })).toHaveProperty("form");
  expect(listTeacherRecords().filter(row => row.draft.name === create.name)).toHaveLength(2);
  expect(getTeacherRecord(id)?.published).toBeNull();
});

it("写入前重新校验教务权限", async () => {
  const before = listActivity();
  vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("需要管理口令"));
  await expect(updateTeacherAction({ ...create, revision: 5 })).rejects.toThrow("需要管理口令");
  expect(listActivity()).toEqual(before);
});
