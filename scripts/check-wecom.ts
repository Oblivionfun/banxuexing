import { isAbsolute } from "node:path";
import { readableFile, readWecomConfig } from "./wecom-config";

function check() {
  const [path, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error();
  const env = path ? readWecomConfig(path) : process.env;
  const get = (key: string) => env[key]?.trim() || "";
  const id = (key: string) => /^[^\s*,]+$/.test(get(key));
  const file = (key: string, confidential = false) =>
    isAbsolute(get(key)) && readableFile(get(key), confidential);
  const site = get("SITE_URL");
  const archive = get("WECOM_ARCHIVE_SECRET");
  const app = get("WECOM_APP_SECRET");
  const checks = {
    "站点地址 SITE_URL 使用 HTTPS": URL.canParse(site) && new URL(site).protocol === "https:",
    "企业标识 WECOM_CORP_ID": id("WECOM_CORP_ID"),
    "存档凭据 WECOM_ARCHIVE_SECRET 独立配置": !!archive && archive !== app,
    "公钥版本 WECOM_PUBLIC_KEY_VERSION": /^[1-9]\d*$/.test(get("WECOM_PUBLIC_KEY_VERSION")),
    "私钥 WECOM_PRIVATE_KEY_PATH 可读且仅限属主": file("WECOM_PRIVATE_KEY_PATH", true),
    "官方 SDK WECOM_SDK_PATH 文件可读": file("WECOM_SDK_PATH"),
    "单个测试群 WECOM_ROOM_ID": id("WECOM_ROOM_ID"),
    "单个测试成员 WECOM_SENDER_ID": id("WECOM_SENDER_ID"),
  };
  for (const [title, ok] of Object.entries(checks)) console.log(ok ? "[已填]" : "[待检查]", title);
  console.log(app && app !== archive ? "[已填]" : "[待检查]", "可选的客户群查询凭据 WECOM_APP_SECRET");
  console.log("仅检查本地配置。未联网、未加载 SDK、未验证凭据和授权，未启动同步。");
  if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
}

try {
  check();
} catch {
  console.error("请只指定一个可读的非空配置文件，权限设为 600，禁止使用符号链接。");
  process.exitCode = 2;
}
