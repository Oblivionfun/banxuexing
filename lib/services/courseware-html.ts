import "server-only";
import { createHash } from "node:crypto";
import {
  assembleStandaloneHtml, STANDALONE_HTML_CSP, STANDALONE_PLAYER_STRING_KEYS, type StandalonePlayerStrings,
} from "@openmaic/exporter/html";
import type { Deck } from "@/lib/courseware";
import { playerScript, playerStyle } from "@/lib/courseware-player";
import { classroomManifest } from "@/lib/services/courseware-openmaic";
import { designColor } from "@/lib/services/courseware-pptx";

const labels: Partial<StandalonePlayerStrings> = {
  previous: "上一页", next: "下一页", playbackStart: "开始学习",
  quizAnswerPlaceholder: "先写下你的思路，再对照解析", quizReferenceAnswer: "参考解析",
  scriptRequired: "请将文件保存到本机，用支持 JavaScript 的浏览器打开。",
  startFailed: "课堂未能打开，请重新下载后再试。",
};
const strings = Object.fromEntries(STANDALONE_PLAYER_STRING_KEYS.map(key => [key, labels[key] ?? ""])) as StandalonePlayerStrings;
const colors = ["paper", "surface", "rule", "rule-strong", "ink", "ink-2", "brand", "brand-tint", "brand-hover"]
  .map(name => `--${name}:${designColor(name)}`).join(";");

// 只允许内置播放器运行。纯文本课堂无需通用导出模板中的动态脚本、媒体或嵌套页面权限。
const digest = createHash("sha256").update(playerScript).digest("base64");
const policy = `default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'`;

export async function renderOfflineClassroom(deck: Deck) {
  const html = assembleStandaloneHtml({
    manifest: await classroomManifest(deck),
    lang: "zh-CN", config: { strings },
    playerScript, playerStyle: `:root{${colors}}${playerStyle}`,
  });
  if (!html.includes(STANDALONE_HTML_CSP)) throw new Error("离线课堂缺少安全策略");
  return html.replace(STANDALONE_HTML_CSP, policy)
    .replace("<head>", '<head>\n<meta name="format-detection" content="telephone=no,email=no,address=no">');
}
