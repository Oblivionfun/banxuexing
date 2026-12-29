import "server-only";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { and, asc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { groupEntries, groupSources } from "@/lib/db/schema";
import { getSetting } from "@/lib/queries";
import { localReader } from "@/lib/services/local-sync";

const ack = z.object({ messageId: z.string(), duplicate: z.boolean(), added: z.number().int().nonnegative() }).strict();

function send(input: string) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile("/bin/bash", [join(process.cwd(), "scripts/group-demo/send-auto.sh")], {
      timeout: 25000, maxBuffer: 1024, env: { NODE_ENV: process.env.NODE_ENV, HOME: process.env.HOME, PATH: "/usr/bin:/bin", SSH_AUTH_SOCK: process.env.SSH_AUTH_SOCK },
    }, (err, output) => err ? reject(new Error("同步未完成")) : resolve(output));
    child.stdin?.on("error", reject);
    child.stdin?.end(input);
  });
}

/** 仅供独立后台任务调用。网络失败、回执丢失都保留队列，同一来源在两端均有唯一键。 */
export async function flushAutoQueue(transmit = send) {
  if (process.env.BXX_AUTO_REMOTE !== "1" || !localReader()?.target) return 0;
  const db = getDb();
  const jobs = db.select({ id: groupSources.id, messageId: groupSources.messageId, channel: groupSources.channel,
    recordedAt: groupSources.recordedAt }).from(groupSources).where(eq(groupSources.delivery, "queued"))
    .orderBy(asc(groupSources.id)).limit(10).all();
  let sent = 0;
  for (const { id, ...header } of jobs) {
    if (getSetting("local_auto_paused") === "1") break;
    const entries = db.select({ kind: groupEntries.kind, text: groupEntries.text, subject: groupEntries.subject,
      day: groupEntries.day, due: groupEntries.due }).from(groupEntries)
      .where(and(eq(groupEntries.sourceId, id), ne(groupEntries.kind, "other"))).orderBy(asc(groupEntries.id)).all();
    if (!entries.length) throw new Error("自动分拣结果缺失");
    const receipt = ack.parse(JSON.parse(await transmit(JSON.stringify({ ...header, entries }))));
    if (receipt.messageId !== header.messageId || receipt.added !== (receipt.duplicate ? 0 : entries.length))
      throw new Error("自动同步回执不匹配");
    sent += db.update(groupSources).set({ delivery: "synced" }).where(and(
      eq(groupSources.id, id), eq(groupSources.delivery, "queued"))).run().changes;
  }
  return sent;
}
