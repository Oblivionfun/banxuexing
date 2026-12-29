import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { recordDeliveredGroup } from "@/lib/services/group-records";

// 复用服务器应用的 SQLite 与迁移。固定 SSH 命令以站点账号运行，不提供公网写入接口。
async function run() {
  const dir = process.env.DATA_DIR;
  if (!dir || !isAbsolute(dir) || !existsSync(join(dir, "db/app.db"))) throw new Error();
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 1024 * 1024) throw new Error();
    chunks.push(chunk);
  }
  const packet = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
  console.log(JSON.stringify(recordDeliveredGroup(packet)));
}

run().catch(() => {
  console.error("单群同步失败，请检查版本、消息格式和资料库。");
  process.exitCode = 1;
});
