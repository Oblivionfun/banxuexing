import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getDb, getSqlite } from "@/lib/db";
import { activity, inbox, lessons, settings } from "@/lib/db/schema";
import { listInbox } from "@/lib/queries";
import { closeItem, receive, receiveArchive } from "@/lib/services/inbox";
import { syncArchivePage } from "@/lib/services/wecom-sync";
import { todayKey } from "@/lib/time";
import { archiveEvent } from "@/lib/wecom-archive";

const dir = mkdtempSync(join(tmpdir(), "bxx-wecom-"));
beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
});
beforeEach(() => {
  expect(getSqlite().name).toBe(join(dir, "db", "app.db"));
  getDb().delete(settings).run();
  getDb().delete(inbox).run();
  getDb().delete(activity).run();
});
afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const scope = {
  corpId: "example-corp", roomId: "example-group", senderId: "example-member",
  authorizedSince: Date.UTC(2025, 0, 1), consentVerified: true,
};
const message = {
  msgid: "example-message", action: "send", msgtype: "text",
  roomid: scope.roomId, from: scope.senderId, tolist: ["example-recipient"],
  msgtime: Date.UTC(2025, 0, 1, 16, 1), text: { content: " 示例：今天数学课后作业 " },
};
const recall = {
  ...message, action: "recall", msgtype: "revoke", msgid: "example-recall",
  revoke: { pre_msgid: message.msgid },
};

it("未核实同意、未到授权时间、私聊、其他群或其他人均不进待确认箱", () => {
  expect(receiveArchive(message, { ...scope, consentVerified: false })).toBe("scope");
  expect(receiveArchive(message, { ...scope, roomId: "*" })).toBe("scope");
  expect(receiveArchive({ ...message, msgtime: scope.authorizedSince - 1 }, scope)).toBe("scope");
  expect(receiveArchive({ ...message, roomid: "" }, scope)).toBe("invalid");
  expect(receiveArchive({ ...message, roomid: "elsewhere" }, scope)).toBe("scope");
  expect(receiveArchive({ ...message, from: "other" }, scope)).toBe("scope");
  expect(listInbox()).toEqual([]);
});

it("拒绝时间单位错误、未来时间、无效文本和异常撤回，跳过附件和系统消息", () => {
  for (const patch of [{ msgtime: 1700000000 }, { msgtime: Date.now() + 60000 }, { msgid: "" },
    { text: { content: "  " } }, { text: { content: "a".repeat(8001) } }, { ...recall, revoke: {} }]) {
    expect(receiveArchive({ ...message, ...patch }, scope)).toBe("invalid");
  }
  expect(receiveArchive({ ...message, msgtype: "file" }, scope)).toBe("unsupported");
  expect(receiveArchive({ ...message, action: "switch" }, scope)).toBe("unsupported");
  expect(listInbox()).toEqual([]);
});

it("跨日按原消息的北京时间处理，重复投递只留一份，操作日志不含正文或身份字段", () => {
  expect(receiveArchive(message, scope)).toBe("pending");
  expect(receiveArchive(message, scope)).toBe("duplicate");
  const items = listInbox();
  expect(items).toHaveLength(1);
  expect(items[0].body).toBe(message.text.content.trim());
  expect(todayKey(items[0].createdAt)).toBe("2025-01-02");
  expect(JSON.stringify(items)).not.toContain("example-");
  const entries = getDb().select().from(activity).all();
  expect(entries).toHaveLength(1);
  expect(JSON.stringify(entries)).not.toMatch(/example-|数学/);
  expect(getDb().select().from(lessons).all()).toEqual([]);
  expect(archiveEvent(message, { ...scope, corpId: "other" })).not.toEqual(archiveEvent(message, scope));
});

it("其他群无法撤回，原群撤回清除原文，重复撤回和原文重放不恢复", () => {
  expect(receiveArchive(message, scope)).toBe("pending");
  expect(receiveArchive({ ...recall, roomid: "elsewhere" }, scope)).toBe("scope");
  expect(listInbox()).toHaveLength(1);
  expect(receiveArchive(recall, scope)).toBe("recalled");
  expect(receiveArchive(recall, scope)).toBe("duplicate");
  expect(receiveArchive(message, scope)).toBe("duplicate");
  expect(listInbox()).toEqual([]);
  expect(listInbox(true)[0].body).toBe("原消息已撤回");
});

it("先撤回后收到原文也不会恢复，不影响同 ID 手工投递", () => {
  const msgid = "example-late";
  expect(receiveArchive({ ...recall, revoke: { pre_msgid: msgid } }, scope)).toBe("recalled");
  expect(receiveArchive({ ...message, msgid }, scope)).toBe("duplicate");
  expect(listInbox()).toEqual([]);
  expect(receive({ kind: "wechat", body: "示例手动导入", messageId: msgid }).duplicate).toBe(false);
  expect(listInbox()[0].body).toBe("示例手动导入");
});

it("撤回已处理的材料保留课程关联并提示复核", () => {
  const msgid = "example-linked";
  expect(receiveArchive({ ...message, msgid }, scope)).toBe("pending");
  closeItem(listInbox()[0].id, 42);
  expect(receiveArchive({ ...recall, revoke: { pre_msgid: msgid } }, scope)).toBe("recalled");
  expect(listInbox(true)[0]).toMatchObject({ lessonId: 42, body: "原消息已撤回" });
  expect(getDb().select().from(activity).all().at(-1)?.summary).toContain("复核");
});

const verify = async () => ({ ...scope });
const batch = { count: 2, last: "9007199254740993", messages: [message] };

it("自动采集保留 64 位进度，断网重试不会漏收、重复写入或覆盖撤回", async () => {
  await expect(syncArchivePage({ verify, pull: async after => {
    expect(after).toBe("0");
    return batch;
  } })).resolves.toMatchObject({ pending: 1 });
  await expect(syncArchivePage({ verify, pull: async () => { throw new Error("离线"); } })).rejects.toThrow("离线");
  await expect(syncArchivePage({ verify, pull: async after => {
    expect(after).toBe(batch.last);
    return { last: "9007199254740995", count: 2, messages: [message, recall] };
  } })).resolves.toMatchObject({ pending: 0, recalled: 1 });
  expect(listInbox()).toEqual([]);
  expect(listInbox(true)).toHaveLength(1);
  expect(getDb().select().from(lessons).all()).toEqual([]);
});

it("未同意不拉取，采集中授权变化则丢弃本页且不推进进度", async () => {
  const pull = vi.fn(async () => batch);
  const denied = { ...scope, consentVerified: false };
  await expect(syncArchivePage({ verify: async () => denied, pull })).rejects.toThrow();
  expect(pull).not.toHaveBeenCalled();
  await expect(syncArchivePage({ verify: vi.fn().mockResolvedValueOnce(scope).mockResolvedValueOnce(denied), pull }))
    .rejects.toThrow("授权已变化");
  expect(listInbox()).toEqual([]);
  expect(getDb().select().from(settings).all()).toEqual([]);
});

it("整页回滚包含已写入的文本、日志和进度，非法序号不能提交", async () => {
  const broken = { ...message, msgid: "bad", text: { content: "" } };
  await expect(syncArchivePage({ verify, pull: async () => ({ ...batch, messages: [message, broken] }) })).rejects.toThrow();
  for (const last of ["0", "-1", "18446744073709551616"]) {
    await expect(syncArchivePage({ verify, pull: async () => ({ ...batch, last }) })).rejects.toThrow();
  }
  expect(listInbox()).toEqual([]);
  expect(getDb().select().from(activity).all()).toEqual([]);
  expect(getDb().select().from(settings).all()).toEqual([]);
});

it("无关消息页也能推进进度，延迟返回的旧任务不能覆盖新进度", async () => {
  await expect(syncArchivePage({ verify, pull: async () => {
    await syncArchivePage({ verify, pull: async () => ({ ...batch, messages: [] }) });
    return { ...batch, last: "1" };
  } })).rejects.toThrow("其他任务");
  await syncArchivePage({ verify, pull: async after => {
    expect(after).toBe(batch.last);
    return { last: after, count: 0, messages: [] };
  } });
  expect(listInbox()).toEqual([]);
});
