import { createHash } from "node:crypto";
import { z } from "zod";

const identifier = z.string().min(1).max(256).regex(/^[^\s*,]+$/);
const millis = z.number().int().min(1_000_000_000_000).max(8_640_000_000_000_000);

// 由可信采集端按企业、群和发送人核验。授权状态不得取自消息正文。
const scopeSchema = z.object({
  corpId: identifier,
  roomId: identifier,
  senderId: identifier,
  authorizedSince: millis,
  consentVerified: z.literal(true),
});
const envelope = z.object({
  roomid: identifier,
  from: identifier,
  msgid: identifier,
  msgtime: millis,
  action: z.string(),
  msgtype: z.string(),
});
const text = z.object({ text: z.object({ content: z.string().trim().min(1).max(8000) }) });
const recall = z.object({ revoke: z.object({ pre_msgid: identifier }) });

export type ArchiveScope = Omit<z.infer<typeof scopeSchema>, "consentVerified"> & {
  consentVerified: boolean;
};

type ArchiveEvent =
  | { kind: "skip"; reason: "scope" | "invalid" | "unsupported" }
  | { kind: "text"; dedup: string; at: Date; body: string }
  | { kind: "recall"; dedup: string; at: Date };

// 只接受已由官方 SDK 解出的单条消息。原始群号、成员列表及其他附带字段不进入待确认箱。
export function archiveEvent(raw: unknown, scope: ArchiveScope, now = Date.now()): ArchiveEvent {
  if (!scopeSchema.safeParse(scope).success) return { kind: "skip", reason: "scope" };
  const result = envelope.safeParse(raw);
  if (!result.success) return { kind: "skip", reason: "invalid" };
  const msg = result.data;
  if (msg.roomid !== scope.roomId || msg.from !== scope.senderId || msg.msgtime < scope.authorizedSince) {
    return { kind: "skip", reason: "scope" };
  }
  if (msg.msgtime > now) return { kind: "skip", reason: "invalid" };

  // 与手工导入和 MCP 的去重空间隔离，撤回和原消息使用同一个键。
  const key = (id: string) => createHash("sha256")
    .update(JSON.stringify(["wecom-archive", scope.corpId, msg.roomid, msg.from, id])).digest("hex");
  const at = new Date(msg.msgtime);
  if (msg.action === "recall" && msg.msgtype === "revoke") {
    const target = recall.safeParse(raw);
    if (!target.success) return { kind: "skip", reason: "invalid" };
    return { kind: "recall", dedup: key(target.data.revoke.pre_msgid), at };
  }
  if (msg.action !== "send" || msg.msgtype !== "text") return { kind: "skip", reason: "unsupported" };
  const content = text.safeParse(raw);
  if (!content.success) return { kind: "skip", reason: "invalid" };
  return { kind: "text", dedup: key(msg.msgid), at, body: content.data.text.content };
}
