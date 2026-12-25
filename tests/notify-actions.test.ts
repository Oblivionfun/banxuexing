import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { notifyAction, previewNotifyAction, testWebhookAction } from "@/app/admin/notify-actions";
import { getDb, getSqlite, STUDENT_ID } from "@/lib/db";
import { lessons, materialSets } from "@/lib/db/schema";
import { getLesson, listSubjects, setSetting } from "@/lib/queries";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireAdmin: vi.fn(async () => {}),
  shareUrl: () => "https://example.invalid/s/example-archive-link",
}));

const dir = mkdtempSync(join(tmpdir(), "bxx-notify-"));
const outbound = vi.fn(async () => Response.json({ errcode: 0 }));
const webhook = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=example-robot-001";
const target = { kind: "lesson", id: 1 } as const;

beforeAll(() => {
  vi.stubGlobal("fetch", outbound);
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
  const owner = { studentId: STUDENT_ID, subjectId: listSubjects()[0].id };
  getDb().insert(lessons).values({
    ...owner, id: target.id, date: "2025-02-01", startTime: "16:00", endTime: "17:00",
    summaryMd: "示例课程内容", homework: "订正练习", status: "done",
  }).run();
  getDb().insert(materialSets).values({ ...owner, id: 1, title: "空资料册" }).run();
});

beforeEach(() => {
  outbound.mockClear();
  setSetting("wecom_webhook", webhook);
});

afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

it("预览不推送，也不返回机器人地址、档案链接和原始标记", async () => {
  const preview = await previewNotifyAction(target);
  expect(preview).toMatchObject({ ok: true, configured: true });
  expect(JSON.stringify(preview)).not.toMatch(/example-archive-link|example-robot|<font/);
  expect(JSON.stringify(preview)).toContain("订正练习");
  expect(await previewNotifyAction({ kind: "set", id: 1 })).toMatchObject({ ok: false });
  expect(await previewNotifyAction({ kind: "lesson", id: 0 })).toMatchObject({ ok: false });
  expect(outbound).not.toHaveBeenCalled();
});

it("未确认、课程内容变化、机器人变化和重复确认都阻止发送，最新预览只能成功一次", async () => {
  const preview = await previewNotifyAction(target);
  if (!preview.ok) throw new Error(preview.error);
  const input = { ...target, version: preview.version, confirm: true } as const;
  await expect(notifyAction({ ...input, confirm: false } as unknown as typeof input)).resolves.toHaveProperty("error");
  setSetting("wecom_webhook", webhook + "-changed");
  await expect(notifyAction(input)).resolves.toHaveProperty("error");
  setSetting("wecom_webhook", webhook);
  getDb().update(lessons).set({ summaryMd: "更新后的示例" }).where(eq(lessons.id, target.id)).run();
  await expect(notifyAction(input)).resolves.toHaveProperty("error");
  expect(outbound).not.toHaveBeenCalled();

  const fresh = await previewNotifyAction(target);
  if (!fresh.ok) throw new Error(fresh.error);
  const confirmed = { ...input, version: fresh.version };
  await expect(notifyAction(confirmed)).resolves.toHaveProperty("message");
  expect(getLesson(target.id)?.lesson.notifiedAt).toBeInstanceOf(Date);
  await expect(notifyAction(confirmed)).resolves.toHaveProperty("error");
  expect(outbound).toHaveBeenCalledTimes(1);
  expect(outbound).toHaveBeenCalledWith(webhook, expect.objectContaining({ body: expect.stringContaining("更新后的示例") }));
});

it("测试发送同样核对机器人地址，配置变化时不发送", async () => {
  await expect(testWebhookAction({ confirm: true, expected: webhook + "-old" })).resolves.toHaveProperty("error");
  expect(outbound).not.toHaveBeenCalled();
  await expect(testWebhookAction({ confirm: true, expected: webhook })).resolves.toHaveProperty("message");
  expect(outbound).toHaveBeenCalledTimes(1);
});

it("已取消或待核实的课，即使有纪要也不能推送", async () => {
  for (const status of ["planned", "cancelled"] as const) {
    const lesson = getDb().insert(lessons).values({
      studentId: STUDENT_ID, subjectId: listSubjects()[0].id, date: "2025-01-01", startTime: "10:00",
      endTime: "11:00", summaryMd: "示例待核实纪要", status,
    }).returning().get();
    expect(await previewNotifyAction({ kind: "lesson", id: lesson.id })).toMatchObject({ ok: false });
  }
  expect(outbound).not.toHaveBeenCalled();
});
