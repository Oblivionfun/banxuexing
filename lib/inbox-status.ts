type InboxRow = { handled: boolean; body: string; lessonId: number; kind: string };

/** 撤回记录可能仍带有关联课程，不能和已忽略混为一类。 */
export function inboxStatus(item: InboxRow | undefined) {
  if (!item) return "missing";
  if (!item.handled) return "pending";
  if (item.kind === "wechat" && item.body === "原消息已撤回") return "recalled";
  return item.lessonId > 0 ? "linked" : "ignored";
}

export const inboxResultLabel = {
  missing: "找不到这条材料",
  recalled: "原消息已撤回",
  linked: "已写入并关联课程",
  ignored: "已忽略这条材料",
} as const;
