import { strictEqual } from "node:assert";
import { resolve } from "node:path";
import { receiveArchive } from "@/lib/services/inbox";

// 通过独立进程向 Playwright 的临时库投递，不在站点暴露测试接口。
process.env.DATA_DIR = resolve("test-results/e2e-data");
const scope = {
  corpId: "example-corp", roomId: "example-room", senderId: "example-member",
  authorizedSince: Date.UTC(2025, 0, 1), consentVerified: true,
};
const common = { from: scope.senderId, roomid: scope.roomId, msgtime: Date.UTC(2025, 0, 1, 16, 1) };
const action = process.argv[2];
if (action === "send") {
  strictEqual(receiveArchive({
    ...common, msgid: "example-1", action, msgtype: "text",
    text: { content: "示例：数学课后总结，复习二次函数。" },
  }, scope), "pending");
} else if (action === "recall") {
  strictEqual(receiveArchive({
    ...common, msgid: "example-2", action, msgtype: "revoke", revoke: { pre_msgid: "example-1" },
  }, scope), "recalled");
} else {
  throw new Error("未知的测试动作");
}
