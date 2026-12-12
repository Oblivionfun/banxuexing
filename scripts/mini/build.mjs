// 在单独的脱敏副本上运行。只改页面和路由，不接触旧项目云函数。
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const dir = path.resolve("data/mini-work/学霸伴学星球");
const read = name => readFileSync(path.join(dir, name), "utf8");
const write = (name, content) => writeFileSync(path.join(dir, name), content);
const config = JSON.parse(read("project.config.json"));
const app = JSON.parse(read("app.json"));
if (config.miniprogramRoot !== "./" || !existsSync(path.join(dir, "安全整改说明.md"))) throw Error("请选择原始脱敏包的工作副本");
const route = "pages/practice/practice";
const page = read("pages/home/home.wxml");
if (!app.pages.includes(route)) {
  const start = page.indexOf("<!-- AI学习工具 -->");
  if (start < 0) throw Error("未找到原版工具区");
  const tools = `<view class="content-card">
  <view class="card-header">
    <text class="card-title">AI 学习工具</text>
    <navigator url="/pages/messages/messages">消息中心</navigator>
  </view>
  <navigator class="ai-tool-full" url="/pages/practice/practice?lab=math">
    <view class="ai-tool-full-info">
      <text class="ai-tool-full-name">分步解题与变式</text>
      <text class="ai-tool-full-desc">先试做，遇到困难再展开步骤</text>
    </view>
    <text class="ai-tool-full-arrow">练习 ›</text>
  </navigator>
  <navigator class="info-row" url="/pages/practice/practice?lab=motion">加速度减半，位移也减半吗？ ›</navigator>
  <view class="divider"></view>
  <view class="info-row" bindtap="useVisualSolve">进入物理可视化实验室 ›</view>
</view>`;
  write("pages/home/home.wxml", page.slice(0, start).replace('<view class="page-container">', '<view class="page-container">\n' + tools) + "</view>\n");
  app.pages.push(route);
  app.tabBar.list[0].text = "学习工具";
  write("app.json", JSON.stringify(app, null, 2));
}
mkdirSync(path.join(dir, "pages/practice"), { recursive: true });
await build({ entryPoints: ["scripts/mini/practice.js"], bundle: true, format: "iife",
  platform: "browser", target: "es2017", outfile: path.join(dir, route + ".js") });
write(route + ".json", JSON.stringify({ navigationBarTitleText: "互动练习" }));
write(route + ".wxml", readFileSync("scripts/mini/practice.wxml", "utf8"));
const design = readFileSync("DESIGN.md", "utf8");
write(route + ".wxss", readFileSync("scripts/mini/practice.wxss", "utf8").replace(/var\(--([\w-]+)\)/g, (_, key) => {
  const line = design.split("\n").find(v => v.startsWith("  " + key + ': "#'));
  if (!line) throw Error("未知设计色 " + key);
  return line.split('"')[1];
}));
for (const page of app.pages) {
  for (const extension of [".js", ".wxml", ".json", ".wxss"]) {
    if (!existsSync(path.join(dir, page + extension))) throw Error("缺少页面文件 " + page + extension);
  }
}
console.log("小程序页面核对完成", app.pages.length);
