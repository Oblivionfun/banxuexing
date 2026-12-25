import "server-only";
import { spawn } from "node:child_process";
import { isAbsolute } from "node:path";
import { todayKey } from "@/lib/time";
import { readGroupFrame, type GroupTarget } from "@/lib/group-ocr";
import { receive } from "./inbox";

export function groupDemo() {
  const { BXX_OCR_BIN: helper, BXX_OCR_MODE: mode, BXX_OCR_ROOM: group, BXX_OCR_SENDER: teacher } = process.env;
  if (!helper || !isAbsolute(helper) || !group || !teacher || (mode !== "sample" && mode !== "window")) return null;
  return { helper, mode, group, teacher } as const;
}

function recognize(target: GroupTarget & { helper: string }, png: Buffer, day: string) {
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(target.helper, [], {
      timeout: 12000, stdio: ["pipe", "pipe", "ignore"],
      env: {
        NODE_ENV: process.env.NODE_ENV, PATH: "/usr/bin:/bin",
        BXX_OCR_ROOM: target.group, BXX_OCR_SENDER: target.teacher, BXX_OCR_DAY: day,
        BXX_OCR_PYTHON: process.env.BXX_OCR_PYTHON ?? "/usr/bin/python3",
      },
    });
    const chunks: Buffer[] = [];
    child.stdout.on("data", chunk => chunks.push(chunk));
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error("本机识别未完成"));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(new Error("识别结果无效")); }
    });
    child.stdin.end(png);
  });
}

export async function processFrame(target: GroupTarget & { helper: string }, png: Buffer, previous: string[]) {
  const day = todayKey();
  const frame = readGroupFrame(await recognize(target, png, day), target, day);
  let added = 0;
  let stable = 0;
  for (const draft of frame.drafts) {
    if (!previous.includes(draft.id)) continue;
    stable++;
    const { duplicate } = receive({ kind: "wechat", body: draft.body, messageId: "demo-ocr-" + draft.id }, "示例群识别");
    if (!duplicate) added++;
  }
  return { matched: frame.matched, ids: frame.drafts.map(d => d.id), added, stable };
}
