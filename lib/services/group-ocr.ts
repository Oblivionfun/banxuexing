import "server-only";
import { spawn } from "node:child_process";
import { isAbsolute } from "node:path";
import { todayKey } from "@/lib/time";
import { readGroupFrame, type GroupTarget, type LocalTarget } from "@/lib/group-ocr";
import { receive } from "./inbox";
import { recordLocalGroup } from "./group-records";
import { getSetting } from "@/lib/queries";

export function groupDemo() {
  const { BXX_OCR_BIN: helper, BXX_OCR_MODE: mode, BXX_OCR_ROOM: group, BXX_OCR_SENDER: teacher } = process.env;
  if (!helper || !isAbsolute(helper) || !group || !teacher || (mode !== "sample" && mode !== "window")) return null;
  return { helper, mode, group, teacher } as const;
}

type Reader = (GroupTarget | LocalTarget) & { helper: string };
export class WindowReadError extends Error {
  constructor(message: string, readonly code?: number) { super(message); }
}

const readErrors: Record<number, string> = {
  3: "未授权辅助功能。请在系统设置的“隐私与安全”里允许启动时显示的读取器，核对名称末尾的版本号。也可选择共享窗口。",
  4: "请只打开一个企业微信客户端，确认已登录。",
  5: "无法唯一确定该群。请在企微主窗口选中该群并保持可见，关闭重复群窗口，或改用共享窗口。",
  6: "客户端没有提供可读的消息文字。可以切换到共享窗口。",
  7: "未能完整读取窗口。请保持窗口可见或改用共享窗口。",
};

function recognize(target: Reader, png: Buffer | null, day: string) {
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(target.helper, [], {
      timeout: 12000, stdio: ["pipe", "pipe", "ignore"],
      env: {
        NODE_ENV: process.env.NODE_ENV, PATH: "/usr/bin:/bin",
        BXX_OCR_ROOM: target.group, BXX_OCR_SENDER: target.teacher, BXX_OCR_DAY: day,
        BXX_OCR_PYTHON: process.env.BXX_OCR_PYTHON ?? "/usr/bin/python3",
        BXX_READ_SOURCE: png ? "window" : "text",
        BXX_LOCAL_SCOPE: "scope" in target ? target.scope : "teaching",
        BXX_LOCAL_CLOCK: "clock" in target ? target.clock : "beijing",
      },
    });
    const chunks: Buffer[] = [];
    child.stdout.on("data", chunk => chunks.push(chunk));
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", code => {
      if (code !== 0) {
        if (!png && code && readErrors[code]) return reject(new WindowReadError(readErrors[code], code));
        return reject(new Error("本机识别未完成"));
      }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(new Error("识别结果无效")); }
    });
    child.stdin.end(png ?? undefined);
  });
}

export async function processFrame(target: Reader, png: Buffer | null, previous: string[]) {
  const day = todayKey();
  const frame = readGroupFrame(await recognize(target, png, day), target, day);
  if ("scope" in target && getSetting("local_auto_paused") === "1") throw new WindowReadError("自动同步已暂停。");
  let added = 0;
  let stable = 0;
  for (const draft of frame.drafts) {
    if (!previous.includes(draft.id)) continue;
    stable++;
    const { duplicate } = "scope" in target
      ? recordLocalGroup(target, draft.body, draft.at)
      : receive({ kind: "wechat", body: draft.body, messageId: "demo-ocr-" + draft.id }, "示例群识别");
    if (!duplicate) added++;
  }
  return { matched: frame.matched, ids: frame.drafts.map(d => d.id), added, stable };
}
