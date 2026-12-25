import { expect, it } from "vitest";
import { inboxStatus } from "@/lib/inbox-status";

it("缺失、待确认、已关联、已忽略和企微撤回分别显示", () => {
  const item = { kind: "wechat", body: "示例", handled: true, lessonId: 0 };
  expect(inboxStatus(undefined)).toBe("missing");
  expect(inboxStatus({ ...item, handled: false })).toBe("pending");
  expect(inboxStatus(item)).toBe("ignored");
  expect(inboxStatus({ ...item, lessonId: 7 })).toBe("linked");
  const recalled = { ...item, body: "原消息已撤回" };
  expect(inboxStatus(recalled)).toBe("recalled");
  expect(inboxStatus({ ...recalled, lessonId: 7 })).toBe("recalled");
  expect(inboxStatus({ ...recalled, handled: false })).toBe("pending");
  expect(inboxStatus({ ...recalled, kind: "meeting" })).toBe("ignored");
});
