// 用隔离的临时群验证登录项管道。读取器由固定示例替身提供，不访问企微或线上。
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

if (process.platform !== "darwin") throw new Error("请在 macOS 登录会话中运行");
const dir = mkdtempSync(join(tmpdir(), "bxx-check-ax-"));
const bin = join(dir, "read-frame.sh");
const target = { group: "示例授权群", teacher: "示例老师", scope: "teaching", clock: "beijing" };
const python = execFileSync("/bin/bash", ["-c", "command -v python3"], { encoding: "utf8" }).trim();
Object.assign(process.env, { DATA_DIR: dir, BXX_OCR_BIN: bin, BXX_OCR_MODE: "local", BXX_AUTO_REMOTE: "0",
  BXX_OCR_PYTHON: python, HOSTNAME: "127.0.0.1", SITE_URL: "http://127.0.0.1:3366" });
try {
  for (const name of ["read-frame.sh", "run_visible.py", "draft_messages.py", "visible-text.swift"]) {
    copyFileSync(resolve("scripts/group-demo", name), join(dir, name));
  }
  const executable = execFileSync(python, ["-I", "-B", join(dir,"run_visible.py"), "--name"], { encoding: "utf8" }).trim();
  assert.match(executable, /^visible-text-[a-f0-9]{10}$/);
  const { createWorker } = await import("./worker.ts");
  const { bindLocalTarget } = await import("../../lib/services/local-sync.ts");
  const { getSetting, listGroupAssignments, groupWorkerStatus, groupSyncCounts } = await import("../../lib/queries.ts");
  const { getSqlite } = await import("../../lib/db/index.ts");
  assert.equal(getSqlite().name, join(dir, "db/app.db"));
  assert.equal(bindLocalTarget(target), true);
  const worker = createWorker();
  const read = async () => {
    await worker.poll();
    return JSON.parse(getSetting("local_auto_heartbeat"));
  };
  function example(rows, group = target.group) {
    writeFileSync(join(dir,executable), "#!/bin/bash\n" +
      '[[ "$BXX_OCR_SENDER" == "示例老师" && "$BXX_OCR_ROOM" == "示例授权群" ]] || exit 5\n' +
      (typeof rows === "number" ? "exit " + rows : "cat <<'DEMO'\n" +
        JSON.stringify({ source: "wecom_rows", group, rows }) + "\nDEMO\n"), { mode: 0o700 });
  }
  for (const code of [3, 5, 6, 7]) {
    example(code);
    assert.equal((await read()).reason, code);
    assert.equal(groupWorkerStatus().trusted, code !== 3);
  }
  const other = { name: "示例同学", body: "作业：练习册第五页" };
  const row = { name: target.teacher, body: "数学作业：练习册第六页" };
  example([other]);
  assert.equal((await read()).matchedCount, 0);
  example([other,row]);
  assert.equal((await read()).addedCount, 0);
  example([row],"其他示例群");
  assert.equal((await read()).state, "waiting");
  example([other,row]);
  assert.equal((await read()).addedCount, 0);
  assert.equal((await read()).addedCount, 1);
  assert.equal((await read()).addedCount, 0);
  const extra = {name:target.teacher,body:"语文作业：背诵第一段"};
  example([row,extra]);
  assert.equal((await read()).addedCount, 0);
  assert.equal((await read()).addedCount, 1);
  assert.equal((await read()).addedCount, 0);
  assert.deepEqual(groupWorkerStatus().counts, { matched:2, stable:2, added:0 });
  assert.deepEqual(groupSyncCounts(), {total:2, queued:0});
  assert.deepEqual(listGroupAssignments().map(i=>i.subject), ["数学","语文"]);
  getSqlite().close();
  console.log("登录任务、读取异常、错群清空、成员过滤和连续两轮新增通过。重复读取新增 0，线上队列 0。");
} finally {
  rmSync(dir, {recursive:true,force:true});
}
