import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getSetting, setSetting } from "@/lib/queries";
import type { ArchiveScope } from "@/lib/wecom-archive";
import { receiveArchive } from "./inbox";

const sequence = z.string().regex(/^(0|[1-9]\d{0,19})$/)
  .refine(s => BigInt(s) <= BigInt("18446744073709551615"));
const pageSchema = z.object({
  last: sequence,
  count: z.number().int().min(0).max(100),
  messages: z.array(z.unknown()).max(100),
});

type Source = {
  verify: () => Promise<ArchiveScope>;
  pull: (after: string, scope: ArchiveScope) => Promise<unknown>;
};

// 先验证采集权限，再读取一页。拉取期间不持有 SQLite 写锁。
export async function syncArchivePage({ verify, pull }: Source) {
  const scope = await verify();
  if (scope.consentVerified !== true) throw new Error("未确认授权");
  const key = "wecom_seq_" + createHash("sha256")
    .update(JSON.stringify([scope.corpId, scope.roomId, scope.senderId])).digest("hex");
  const after = sequence.parse(getSetting(key) ?? "0");
  const page = pageSchema.parse(await pull(after, { ...scope }));
  if (page.messages.length > page.count || (page.count === 0
    ? page.last !== after : BigInt(page.last) <= BigInt(after))) throw new Error("存档页序号异常");
  if (!page.count) return { count: 0, pending: 0, recalled: 0 };

  const current = await verify();
  if (!current.consentVerified || current.corpId !== scope.corpId || current.roomId !== scope.roomId ||
      current.senderId !== scope.senderId || current.authorizedSince !== scope.authorizedSince) {
    throw new Error("拉取期间授权已变化");
  }
  return getDb().transaction(() => {
    if ((getSetting(key) ?? "0") !== after) throw new Error("已有其他任务推进进度");
    let pending = 0;
    let recalled = 0;
    for (const message of page.messages) {
      const status = receiveArchive(message, scope);
      if (status === "invalid") throw new Error("存档文本或撤回消息格式异常");
      if (status === "pending") pending++;
      if (status === "recalled") recalled++;
    }
    setSetting(key, page.last);
    return { count: page.count, pending, recalled };
  }, { behavior: "immediate" });
}
