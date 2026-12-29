import { isAbsolute, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { getSetting, setSetting } from "@/lib/queries";
import { processFrame, WindowReadError } from "@/lib/services/group-ocr";
import { migrateLocalGroup } from "@/lib/services/group-records";
import { localReader } from "@/lib/services/local-sync";

const heartbeatKey = "local_auto_heartbeat";
const paused = () => getSetting("local_auto_paused") === "1";
type State = "active" | "waiting" | "offline" | "unbound" | "paused";
const pollMs = 30_000;
const repeatMs = 3_000;

function previousTimes() {
  try {
    const data = JSON.parse(getSetting(heartbeatKey) ?? "{}");
    return {
      lastOk: Number.isSafeInteger(data.lastOk) ? data.lastOk : 0,
      lastAdded: Number.isSafeInteger(data.lastAdded) ? data.lastAdded : 0,
    };
  } catch { return { lastOk: 0, lastAdded: 0 }; }
}

/** 每个资料库的绑定不可变。只在连续成功的两次采集中沿用上一帧的去重键。 */
export function createWorker() {
  const times = previousTimes();
  let previous: string[] = [];

  function record(state: State, info: { reason?: number; matchedCount?: number; stableCount?: number; addedCount?: number } = {}) {
    if (state !== "active") previous = [];
    setSetting(heartbeatKey, JSON.stringify({ at: Date.now(), state, ...times, ...info }));
    return pollMs;
  }

  async function poll() {
    if (paused()) return record("paused");
    const reader = localReader();
    if (!reader) return record("offline");
    if (!reader.target) return record("unbound");
    // 休眠恢复后先重新取样，不能隔着长时间断档直接入账。
    if (Date.now() - times.lastOk > pollMs * 2) previous = [];
    try {
      const frame = await processFrame({ ...reader.target, helper: reader.helper }, null, previous);
      if (!frame.matched) return record("waiting", { reason: 5 });
      times.lastOk = Date.now();
      if (frame.added) times.lastAdded = times.lastOk;
      previous = frame.ids;
      record("active", { matchedCount: frame.ids.length, stableCount: frame.stable, addedCount: frame.added });
      return frame.stable < frame.ids.length ? repeatMs : pollMs;
    } catch (error) {
      if (paused()) return record("paused");
      return error instanceof WindowReadError ? record("waiting", { reason: error.code }) : record("offline");
    }
  }

  return { poll, stop: () => record("offline") };
}

// 与读取分开调度。网络慢不影响采集；未授予辅助功能权限时也能投递窗口识别和补录内容。
export async function deliver() {
  if (process.env.BXX_AUTO_REMOTE !== "1" || paused() || !localReader()?.target) return;
  const { flushAutoQueue } = await import("@/lib/services/group-delivery");
  await flushAutoQueue();
}

async function main() {
  if (!isAbsolute(process.env.DATA_DIR ?? "")) throw new Error("需要独立资料库");
  const reader = localReader();
  if (!reader) throw new Error("需要本机模式");
  if (reader.target) migrateLocalGroup(reader.target);
  const worker = createWorker();
  console.log(process.env.BXX_AUTO_REMOTE === "1"
    ? "已启动后台进程，自动投递已开启。"
    : "已启动后台进程，仅保存在本机。");
  const stop = new AbortController();
  process.once("SIGINT", () => stop.abort());
  process.once("SIGTERM", () => stop.abort());

  async function loop(job: () => Promise<number | void>) {
    while (!stop.signal.aborted) {
      let ms = pollMs;
      try {
        ms = (await job()) ?? pollMs;
      } catch {
        // 日志中不写入群名、发言人、聊天内容或底层异常。
        console.error(job === deliver ? "本轮投递未完成，将自动重试。" : "本轮采集未完成，将自动重试。");
      }
      await sleep(ms, undefined, { signal: stop.signal }).catch(() => {});
    }
  }
  await Promise.all([loop(worker.poll), loop(deliver)]);
  worker.stop();
}

if (process.argv[1] === resolve("scripts/group-demo/worker.ts")) {
  main().catch(() => {
    console.error("企微采集进程启动失败，请检查本机资料库和启动方式。");
    process.exitCode = 1;
  });
}
