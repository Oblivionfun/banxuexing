import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { bindLocalGroup, importLocalHistory, setAutoPaused } from "@/app/admin/local-sync-actions";
import { getSqlite } from "@/lib/db";
import { listInbox, listGroupAssignments, listGroupEntries, groupSyncCounts, latestGroupAssignmentDay } from "@/lib/queries";
import { localReader } from "@/lib/services/local-sync";
import { processFrame } from "@/lib/services/group-ocr";
import { flushAutoQueue } from "@/lib/services/group-delivery";
import { recordDeliveredGroup, recordLocalGroup, migrateLocalGroup } from "@/lib/services/group-records";
import { localMessageId } from "@/lib/group-ocr";
import { readGroupFrame } from "@/lib/group-ocr";

const dir = mkdtempSync(join(tmpdir(), "bxx-sync-"));
const helper = join(dir, "read.sh");
const host = "127.0.0.1:3366";
let origin = "http://" + host;
const target = { group: "示例群", teacher: "示例老师", scope: "teaching", clock: "mac" };
const body = "课后总结：今天学了分数。";
const transcript = "示例老师 2025-02-02 15:04:25\n" + body + "\n示例家长 2025-02-02 15:10\n收到";
const frame = {
  schema_version: 1, matched: true, draft: true, messages: [{
    name: target.teacher, name_source: "ocr_visible", time: "2025-02-02 15:00",
    content: body, review_required: true,
  }],
};
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host, origin }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => {}) }));

beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BXX_OCR_BIN", helper);
  vi.stubEnv("HOSTNAME", "127.0.0.1");
  vi.stubEnv("SITE_URL", origin);
  vi.stubEnv("BXX_OCR_MODE", "local");
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
  writeFileSync(helper, "#!/bin/bash\ncat >/dev/null\ncat <<'JSON'\n" + JSON.stringify(frame) + "\nJSON\n", { mode: 0o700 });
});

afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

it("仅限本机同源教务，须明确绑定且不能改绑", async () => {
  const form = new FormData();
  for (const [name, value] of Object.entries(target)) form.set(name, value);
  expect(await bindLocalGroup(form)).toBeTruthy();
  form.set("consent", "on");
  origin = "http://untrusted.invalid";
  expect(await bindLocalGroup(form)).toBeTruthy();
  expect(localReader()?.target).toBeNull();
  origin = "http://" + host;
  expect(await bindLocalGroup(form)).toBe("");
  form.set("group", "另一群");
  expect(await bindLocalGroup(form)).toBeTruthy();
  expect(localReader()?.target).toEqual(target);
  vi.stubEnv("HOSTNAME", "0.0.0.0");
  expect(localReader()).toBeNull();
  expect(await importLocalHistory(transcript)).toHaveProperty("error");
  vi.stubEnv("HOSTNAME", "127.0.0.1");
});

it("稳定两次后直接记入档案，文本补录和窗口使用同一个北京时间去重键", async () => {
  const reader = { helper, ...localReader()!.target! };
  const first = await processFrame(reader, null, []);
  expect(first).toMatchObject({ added: 0, stable: 0 });
  expect(listInbox()).toHaveLength(0);
  expect(await processFrame(reader, null, first.ids)).toMatchObject({ added: 1, stable: 1 });
  expect(await processFrame(reader, Buffer.from("示例"), first.ids)).toMatchObject({ added: 0, stable: 1 });
  expect(listGroupEntries()[0]).toMatchObject({kind:"feedback", day:"2025-02-02", delivery:"local"});
  expect(await importLocalHistory(transcript)).toEqual({ added: 0, duplicates: 1, skipped: 1 });
  expect(await importLocalHistory(transcript.replaceAll("02-02", "02-01"))).toEqual({ added: 1, duplicates: 0, skipped: 1 });
  expect(await importLocalHistory("文".repeat(90000))).toHaveProperty("error");
  expect(await importLocalHistory((transcript + "\n").repeat(301))).toHaveProperty("error");

  expect(listInbox()).toHaveLength(0);
  expect(listGroupEntries()).toHaveLength(2);
  expect(groupSyncCounts()).toEqual({ total: 2, queued: 0 });
});

it("不采信格式错误或未来的日期", () => {
  for (const time of ["2025-02-30 01:23", "2099-01-01 18:30", "2025-02-02 24:91"]) {
    const raw = { ...frame, messages: [{ ...frame.messages[0], time }] };
    expect(readGroupFrame(raw, target).drafts[0].at).toBeUndefined();
  }
});

it("只迁移匹配绑定的旧消息，失败重试不泄露原文或其他成员，自动入账不造课", async () => {
  vi.stubEnv("BXX_AUTO_REMOTE", "1");
  const bound = localReader()!.target!;
  const at = new Date("2025-03-08T06:00:00Z");
  const message = "2025.03.08.所有作业\n语文作业：背诵第6段\n数学作业：\n1.练习册第六页\n2.复习错题\n谢谢家长";
  const insert = getSqlite().prepare("insert into inbox(kind, dedup, body, created_at) values ('wechat', ?, ?, ?)");
  insert.run("local-" + localMessageId(target,"2025-03-08",message), message, at.getTime());
  insert.run("local-" + "f".repeat(64), "未绑定消息", at.getTime());
  expect(migrateLocalGroup(bound)).toBe(1);
  expect(migrateLocalGroup(bound)).toBe(0);
  expect(listInbox().map(r=>r.body)).toEqual(["未绑定消息"]);
  expect(listGroupAssignments()).toHaveLength(3);
  expect(latestGroupAssignmentDay()).toEqual({day:"2025-03-08",count:3});
  expect(recordLocalGroup(bound, message, new Date("2025-03-09T10:00:00Z")).duplicate).toBe(true);
  const paused = new FormData();
  paused.set("paused", "1");
  await setAutoPaused(paused);
  expect(await flushAutoQueue(async () => { throw new Error(); })).toBe(0);
  paused.set("paused", "0");
  await setAutoPaused(paused);
  await expect(flushAutoQueue(async () => "{}")).rejects.toThrow();
  expect(groupSyncCounts().queued).toBe(1);
  expect(await flushAutoQueue(async raw => {
    for (const value of ["原文", "谢谢家长", target.group, target.teacher, "未绑定消息"]) expect(raw).not.toContain(value);
    const data = JSON.parse(raw);
    expect(data.entries).toHaveLength(3);
    expect(() => recordDeliveredGroup({...data, unknown:true})).toThrow();
    expect(() => recordDeliveredGroup({...data, entries:[{...data.entries[0],kind:"other"}]})).toThrow();
    const result = recordDeliveredGroup(data);
    expect(result.duplicate).toBe(true);
    return JSON.stringify(result);
  })).toBe(1);
  expect(groupSyncCounts().queued).toBe(0);
  expect(getSqlite().prepare("select count(*) n from lessons").get()).toEqual({n:0});
  recordLocalGroup(bound, "数学作业第2项取消", at);
  expect(listGroupAssignments()).toHaveLength(2);
  expect(listGroupEntries().filter(r=>r.cancelledBy)).toHaveLength(1);
});
