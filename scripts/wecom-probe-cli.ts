import { readWecomConfig } from "./wecom-config";
import { probeWecom } from "./wecom-probe";

async function main() {
  const [mode, path, ...extra] = process.argv.slice(2);
  if ((mode !== "group" && mode !== "archive") || !path || extra.length) {
    console.error("用法 npm run wecom:probe -- group|archive /受控目录/wecom.env");
    process.exitCode = 2;
    return;
  }
  const result = await probeWecom(mode, readWecomConfig(path), fetch);
  console.log(result.ok ? "[通过]" : "[待检查]", result.message);
  if (result.ok && result.fingerprint && result.since) {
    console.log("核对成员及本次授权范围后可登记 WECOM_APPROVED_SCOPE=" + result.fingerprint);
  } else if (mode === "archive" && result.ok) {
    console.log("缺少同意生效时间，暂不能自动同步。");
    process.exitCode = 1;
  }
  console.log("本次未读取聊天正文，未启动同步。");
  if (!result.ok) process.exitCode = 1;
}

main().catch(() => {
  console.error("核验未完成，请检查独立配置文件及文件权限（600）。");
  process.exitCode = 2;
});
