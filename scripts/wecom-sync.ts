import { spawnSync } from "node:child_process";
import { isAbsolute, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { syncArchivePage } from "@/lib/services/wecom-sync";
import { readableFile, readWecomConfig } from "./wecom-config";
import { probeWecom } from "./wecom-probe";

const path = z.string().refine(isAbsolute);
const config = z.object({
  WECOM_SYNC_ENABLED: z.literal("1"),
  WECOM_APPROVED_SCOPE: z.string().regex(/^[a-f0-9]{64}$/),
  WECOM_AUTHORIZED_SINCE: z.iso.datetime({ offset: true }),
  WECOM_SDK_VERSION: z.literal("4"),
  WECOM_SDK_PATH: path,
  WECOM_PRIVATE_KEY_PATH: path,
  WECOM_PUBLIC_KEY_VERSION: z.string().regex(/^[1-9]\d{0,8}$/),
  WECOM_PYTHON: path,
  WECOM_CORP_ID: z.string().trim().min(1),
  WECOM_ROOM_ID: z.string().trim().min(1),
  WECOM_SENDER_ID: z.string().trim().min(1),
  WECOM_ARCHIVE_SECRET: z.string().trim().min(1),
});
const tokens = new Map<string, { token: string; until: number }>();

async function runPage(file: string) {
  const env = readWecomConfig(file);
  const cfg = config.parse(env);
  if (!readableFile(cfg.WECOM_PRIVATE_KEY_PATH, true) || !readableFile(cfg.WECOM_SDK_PATH)) {
    throw new Error();
  }
  const start = Date.parse(cfg.WECOM_AUTHORIZED_SINCE);
  if (!Number.isFinite(start) || start > Date.now()) throw new Error();
  return syncArchivePage({
    async verify() {
      const result = await probeWecom("archive", env, fetch, tokens);
      if (!result.ok || !result.since || result.since > Date.now() || result.fingerprint !== cfg.WECOM_APPROVED_SCOPE) {
        throw new Error();
      }
      return {
        corpId: cfg.WECOM_CORP_ID, roomId: cfg.WECOM_ROOM_ID, senderId: cfg.WECOM_SENDER_ID,
        authorizedSince: Math.max(start, result.since), consentVerified: true,
      };
    },
    pull(after, scope) {
      const child = spawnSync(cfg.WECOM_PYTHON, ["-I", resolve("scripts/wecom_sdk.py")], {
        input: JSON.stringify({
          after, corp: scope.corpId, room: scope.roomId, sender: scope.senderId, since: scope.authorizedSince,
          sdk: cfg.WECOM_SDK_PATH, keyFile: cfg.WECOM_PRIVATE_KEY_PATH,
          secret: cfg.WECOM_ARCHIVE_SECRET, version: Number(cfg.WECOM_PUBLIC_KEY_VERSION),
        }),
        encoding: "utf8", timeout: 30000, killSignal: "SIGKILL", maxBuffer: 16 * 1024 * 1024,
        env: { PATH: "/usr/bin:/bin", NODE_ENV: process.env.NODE_ENV },
      });
      if (child.status !== 0 || child.error) throw new Error();
      return Promise.resolve(JSON.parse(child.stdout));
    },
  });
}

async function main() {
  const [mode, file, ...extra] = process.argv.slice(2);
  if (!["--once", "--watch"].includes(mode) || !file || extra.length || process.platform !== "linux"
      || !process.env.DATA_DIR || !isAbsolute(process.env.DATA_DIR)
      || !readableFile(resolve(process.env.DATA_DIR, "db/app.db"))) {
    console.error("需 Linux、已有的绝对路径 DATA_DIR 和参数 --once 或 --watch 及独立配置文件。");
    process.exitCode = 2;
    return;
  }
  let failures = 0;
  for (;;) {
    try {
      const result = await runPage(file);
      failures = 0;
      console.log("本页待确认", result.pending, "撤回", result.recalled);
      if (mode === "--once") return;
      await delay(result.count === 100 ? 1000 : 60000);
    } catch {
      console.error("未推进本页进度，请检查授权快照、SDK、配置、网络和数据库。");
      if (mode === "--once" || ++failures >= 3) {
        process.exitCode = 1;
        return;
      }
      await delay(60000);
    }
  }
}

void main();
