import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { saveHistory } from "@/app/admin/history-actions";
import { requireAdmin } from "@/lib/auth";
import { getSqlite } from "@/lib/db";
import { belongsToStudent, historySchema, splitHistory } from "@/lib/history";
import { getMaterialSet, listActivity, listAllLessons, listMaterialSets, listSubjects } from "@/lib/queries";

vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const owner = "林小禾同学";
const raw = `课上课情况：小禾
📅上课时间：
2025年12月25日 

👩‍🏫授课主题：
（1）平面向量

👩‍🎓学生课堂表现：
1.能独立做基础题，已掌握向量基底。
2.下节课预习向量坐标运算。
加油！小禾！
📚课后作业：
1.整理笔记
2.复习

课上课情况：林小禾
📅上课时间：
2025年12月28日

👩‍🏫授课主题：
（1）平面向量
👩‍🎓学生课堂表现：
1.掌握加减、数乘和模长公式。
2.下节课复习集合、不等式。
📚课后作业：
1.整理笔记`;
const rows = splitHistory(raw, owner);

it("拆分跨行日期和主题，去除姓名并保留后续计划与作业", () => {
  expect(rows).toHaveLength(2);
  expect(rows.map(r => r.date)).toEqual(["2025-12-25", "2025-12-28"]);
  expect(rows.map(r => r.topic)).toEqual(["平面向量", "平面向量"]);
  expect(rows[0].note).toContain("向量基底");
  expect(rows[0].note).toContain("预习向量坐标运算");
  expect(rows[0].note).toContain("2.复习");
  expect(rows[0].note).not.toContain("小禾");
  expect(rows[1].note).toContain("模长公式");
  expect(rows[1].note).not.toContain("基底");
});

it("保留有效时刻，日期缺少年份或非法时不猜测，允许显式分隔", () => {
  const parsed = splitHistory("2024/2/29 18:30\r\n主题：语法\r\n课堂练习\n上课日期：2025-02-29\n主题：阅读\n听写\n---\n12月28日\n主题：写作\n作文", owner);
  expect(parsed.map(r => r.date)).toEqual(["2024-02-29", "", ""]);
  expect(parsed.map(r => r.topic)).toEqual(["语法", "阅读", "写作"]);
  expect(parsed[0].note).toContain("18:30");
  expect(parsed[1].note).toContain("2025-02-29");
  expect(parsed[2].note).toContain("12月28日");
  expect(splitHistory("  ", owner)).toHaveLength(0);
});

it("不同学生、日期、超限或未经确认的反馈不能写入", () => {
  expect(belongsToStudent(owner, "小禾")).toBe(true);
  expect(belongsToStudent(owner, "禾")).toBe(false);
  const ok = { owner, subjectId: 1, confirm: true, rows };
  expect(historySchema.safeParse(ok).success).toBe(true);
  expect(historySchema.safeParse({ ...ok, confirm: false }).success).toBe(false);
  for (const invalid of [
    { reported: "其他同学" }, { date: "2999-01-01" }, { date: "" }, { date: "2025-02-29" },
    { topic: "" }, { note: "字".repeat(1001) }, { note: "姓名：小树同学" }, { note: "加油，小禾！" },
  ]) {
    expect(historySchema.safeParse({ ...ok, rows: [rows[1], { ...rows[0], ...invalid }] }).success).toBe(false);
  }
  expect(historySchema.safeParse({ ...ok, rows: Array(51).fill(rows[0]) }).success).toBe(false);
});

const dir = mkdtempSync(join(tmpdir(), "bxx-history-"));
beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BXX_OCR_MODE", "sample");
  const db = getSqlite();
  expect(db.name).toBe(join(dir, "db/app.db"));
  db.prepare("UPDATE students SET name=? WHERE id=1").run(owner);
});
afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it("服务端先鉴权，再验证归属，同名不同反馈整批回滚且不造课时", async () => {
  const subjectId = listSubjects()[0].id;
  const batch = { owner, confirm: true, rows, subjectId };
  vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("未登录"));
  await expect(saveHistory({})).rejects.toThrow("未登录");
  expect(await saveHistory({ ...batch, confirm: false })).toHaveProperty("ok", false);
  expect(await saveHistory({ ...batch, subjectId: 123456 })).toHaveProperty("ok", false);
  expect(await saveHistory({ ...batch, owner: "另一人", rows: rows.map(r => ({ ...r, reported: "" })) })).toHaveProperty("ok", false);
  expect(listMaterialSets()).toHaveLength(0);
  const created = await saveHistory(batch);
  if (!created.ok) throw Error(created.error);
  expect(created.sets.map(s => s.created)).toEqual([true, true]);
  const replay = await saveHistory({ ...batch, rows: [...rows, rows[0]] });
  if (!replay.ok) throw Error(replay.error);
  expect(replay.sets.map(s => s.created)).toEqual([false, false, false]);
  expect(replay.sets[0].id).toBe(created.sets[0].id);
  const collision = await saveHistory({ ...batch, rows: [{ ...rows[0], topic: "另一个主题" }, { ...rows[1], note: "不同反馈" }] });
  expect(collision).toMatchObject({ ok: false, error: expect.stringContaining("本批尚未写入") });
  expect(listMaterialSets(subjectId)).toHaveLength(2);
  expect(getMaterialSet(created.sets[1].id)?.set).toMatchObject({
    title: "2025-12-28 · 平面向量", note: rows[1].note, category: "notes",
  });
  expect(listAllLessons()).toHaveLength(0);
  expect(listActivity()).toHaveLength(2);
  expect(JSON.stringify(listActivity())).not.toContain("小禾");
});
