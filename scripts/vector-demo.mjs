// 复用站点的互动组件和已构建的排版，离线文件不载入 Next、档案或服务端配置。
import { build } from "esbuild";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const chunks = ".next/static/chunks";
const css = readdirSync(chunks)
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(join(chunks, f), "utf8"))
  .filter((s) => s.includes("--brand:") || s.includes(".exam-item") || s.includes("KaTeX_AMS"))
  .sort((a, b) => Number(b.includes("--brand:")) - Number(a.includes("--brand:")))
  .join("\n")
  .replace(/,url\(\.\.\/media\/KaTeX_[^)]+\.(?:woff|ttf)\)format\("[^"]+"\)/g, "")
  .replace(
    /url\((\.\.\/media\/KaTeX_[\w.-]+\.woff2)\)/g,
    (_, asset) => "url(data:font/woff2;base64," + readFileSync(join(chunks, asset)).toString("base64") + ")",
  );
if (
  !css.includes("data:font/woff2") ||
  !css.includes(".exam-item") ||
  !css.includes(".bg-brand-tint") ||
  css.includes("../media/")
) {
  throw Error("缺少试卷样式或离线字体，请先 npm run build");
}
const { outputFiles } = await build({
  stdin: {
    contents:
      'import {createRoot} from "react-dom/client"; import {VectorDemo} from "./app/welcome/vectors/vector-demo"; createRoot(document.getElementById("root")).render(<VectorDemo/>);',
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
  format: "iife",
  jsx: "automatic",
  loader: { ".css": "empty" },
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
});
const js = outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const notices = [
  "katex",
  "react",
  "react-dom",
  "lucide-react",
  "zod",
  "tailwindcss",
  "clsx",
  "class-variance-authority",
  "cn",
  "radix-ui",
  "@radix-ui/react-slot",
]
  .map(
    (name) =>
      name + "\n" + readFileSync(join("node_modules", name, name === "clsx" ? "license" : "LICENSE"), "utf8"),
  )
  .join("\n")
  .replaceAll("--", "—");
const html = [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; connect-src 'none'\">",
  "<title>伴学星 · 平面向量互动课堂</title><style>",
  css,
  '</style></head><body class="bg-paper text-ink">',
  '<header class="bg-brand text-white"><div class="mx-auto flex min-h-14 max-w-5xl items-center justify-between px-4 sm:px-7"><strong>伴学星</strong><span class="text-sm">高中数学　/　离线示例课堂</span></div></header>',
  '<main class="mx-auto max-w-5xl px-4 pt-7 pb-16 sm:px-7 sm:pt-10"><h1 class="text-2xl font-semibold sm:text-3xl">从两个点，读懂一个向量</h1>',
  '<p class="mt-3 mb-6 max-w-2xl text-ink-2">拖动坐标，观察位移与长度怎样改变。再用两节示例课的学习重点，组合一份专属练习。</p>',
  '<div id="root">请在浏览器中打开此文件并允许 JavaScript 运行。</div></main><script>',
  js,
  "</script></body></html>\n<!--\n",
  notices,
  "\n-->",
].join("");
mkdirSync("output", { recursive: true });
const file = "output/伴学星-平面向量互动课堂.html";
writeFileSync(file, html);
console.log(file);
