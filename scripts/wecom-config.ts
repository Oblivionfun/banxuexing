import { lstatSync, readFileSync, accessSync, constants } from "node:fs";
import { parseEnv } from "node:util";

export function readableFile(path: string, confidential = false) {
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || !stat.size || (confidential && (stat.mode & 0o077))) return false;
    accessSync(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

// 单独解析配置，不将文件内容注入 Node 进程环境，也不加载网站 .env。
export function readWecomConfig(path: string) {
  if (!readableFile(path, true)) throw new Error("配置文件不可用");
  return parseEnv(readFileSync(path, "utf8"));
}
