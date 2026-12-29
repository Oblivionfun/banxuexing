import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createWorker, deliver } from "@/scripts/group-demo/worker";
import { WindowReadError } from "@/lib/services/group-ocr";

const mock = vi.hoisted(() => ({
  settings: new Map<string, string>(),
  reader: vi.fn(), read: vi.fn(), flush: vi.fn(),
}));
vi.mock("@/lib/queries", () => ({
  getSetting: (key: string) => mock.settings.get(key),
  setSetting: (key: string, value: string) => mock.settings.set(key, value),
}));
vi.mock("@/lib/services/local-sync", () => ({ localReader: mock.reader }));
vi.mock("@/lib/services/group-ocr", () => ({ processFrame: mock.read, WindowReadError: class extends Error { constructor(message: string, readonly code?: number) { super(message); } } }));
vi.mock("@/lib/services/group-delivery", () => ({ flushAutoQueue: mock.flush }));
vi.mock("@/lib/services/group-records", () => ({ migrateLocalGroup: vi.fn() }));

const target = { group: "示例群", teacher: "示例老师", scope: "teaching", clock: "mac" };
const hit = { matched: true, ids: ["same"], added: 0, stable: 0 };
const beat = () => JSON.parse(mock.settings.get("local_auto_heartbeat")!);
const start = 1_800_000_000_000;

beforeEach(() => {
  vi.useFakeTimers().setSystemTime(start);
  vi.stubEnv("BXX_AUTO_REMOTE", "0");
  mock.settings.clear();
  mock.reader.mockReset().mockReturnValue({ target, helper: "/example" });
  mock.read.mockReset().mockResolvedValue(hit);
  mock.flush.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("发现消息后快速复读，重启只保留时间，不沿用上次未完成的采集", async () => {
  const worker = createWorker();
  expect(await worker.poll()).toBe(3000);
  expect(mock.read).toHaveBeenCalledWith({ ...target, helper: "/example" }, null, []);
  expect(beat()).toEqual({ state: "active", at: start, lastOk: start, lastAdded: 0, matchedCount: 1, stableCount: 0, addedCount: 0 });
  vi.setSystemTime(start + 3000);
  mock.read.mockResolvedValueOnce({ ...hit, added: 1, stable: 1 });
  expect(await worker.poll()).toBe(30000);
  expect(mock.read.mock.lastCall?.[2]).toEqual(hit.ids);
  worker.stop();
  expect(beat()).toMatchObject({ state: "offline", lastOk: start + 3000, lastAdded: start + 3000 });
  await createWorker().poll();
  expect(mock.read.mock.lastCall?.[2]).toEqual([]);
  expect(beat().lastAdded).toBe(start + 3000);
});

it("同名歧义、错群、错误和断档清空上一帧，失败不冒充已成功读取", async () => {
  const worker = createWorker();
  await worker.poll();
  vi.setSystemTime(start + 100);
  mock.read.mockRejectedValueOnce(new WindowReadError("无权限", 3));
  await worker.poll();
  expect(beat()).toMatchObject({ state: "waiting", reason: 3, at: start + 100, lastOk: start });
  await worker.poll();
  expect(mock.read.mock.lastCall?.[2]).toEqual([]);
  mock.read.mockResolvedValueOnce({ ...hit, matched: false });
  await worker.poll();
  expect(beat()).toMatchObject({state: "waiting", reason: 5});
  await worker.poll();
  expect(mock.read.mock.lastCall?.[2]).toEqual([]);
  vi.setSystemTime(start + 120000);
  mock.read.mockRejectedValueOnce(new Error("模拟失败"));
  await worker.poll();
  expect(mock.read.mock.lastCall?.[2]).toEqual([]);
  expect(beat()).toMatchObject({ state: "offline", lastOk: start + 100 });
});

it("暂停和未绑定都不读取、不投递；本机模式即使有数据也不外发", async () => {
  const worker = createWorker();
  await deliver();
  vi.stubEnv("BXX_AUTO_REMOTE", "1");
  mock.settings.set("local_auto_paused", "1");
  await worker.poll();
  await deliver();
  expect(beat().state).toBe("paused");
  mock.settings.set("local_auto_paused", "0");
  mock.reader.mockReturnValue({ target: null, helper: "/example" });
  await worker.poll();
  await deliver();
  expect(beat().state).toBe("unbound");
  expect(mock.read).not.toHaveBeenCalled();
  expect(mock.flush).not.toHaveBeenCalled();
});

it("窗口不可用时投递仍会重试，失败不改变采集状态", async () => {
  vi.stubEnv("BXX_AUTO_REMOTE", "1");
  mock.read.mockRejectedValueOnce(new WindowReadError("示例窗口未授权"));
  await createWorker().poll();
  mock.flush.mockRejectedValueOnce(new Error("模拟断网"));
  await expect(deliver()).rejects.toThrow("模拟断网");
  await deliver();
  expect(mock.flush).toHaveBeenCalledTimes(2);
  expect(beat()).toMatchObject({ state: "waiting", lastOk: 0, lastAdded: 0 });
});
