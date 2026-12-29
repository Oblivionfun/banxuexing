import "server-only";
import type { PPTElement, Slide } from "@openmaic/dsl";
import { exportPptx, proseToPlainText } from "@openmaic/exporter/pptx";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { z } from "zod";
import { ClassroomError } from "@/lib/openmaic";
import { designColor } from "@/lib/services/courseware-pptx";

// 上游返回模型生成的内容。只挑选可独立播放的静态元素，绝不透传 canvas 或 HTML。
const font = /^[\p{L}\p{N} ._-]{1,64}$/u;
const color = /^(?:#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})|rgba?\([\d,. %]{5,32}\)|transparent)$/i;
const allowedStyle = new Map([
  ["color", color], ["background-color", color], ["font-family", font],
  ["font-size", /^(?:[1-9]\d?|1\d{2})px$/], ["font-weight", /^(?:bold|normal)$/],
  ["font-style", /^(?:italic|normal)$/], ["text-align", /^(?:left|right|center|justify)$/],
  ["text-decoration", /^(?:underline|line-through)$/],
]);
const tags = new Set(["span", "p", "div", "em", "strong", "sup", "sub", "ul", "ol", "li"]);
const excluded = new Set(["script", "style", "iframe", "template", "svg", "object", "embed", "noscript"]);

function cleanStyle(value: string) {
  return value.split(";").flatMap(item => {
    const [key, val, extra] = item.split(":").map(s => s.trim());
    return val && extra === undefined && allowedStyle.get(key)?.test(val) ? [key + ":" + val] : [];
  }).join(";");
}

function escapeText(text: string) {
  return text.replace(/[^\t\n\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "").replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>");
}

function richText(input: string) {
  let nodes = 0;
  function walk(node: DefaultTreeAdapterTypes.ChildNode, depth: number): string {
    if (++nodes > 1200 || depth > 32) throw new ClassroomError("课堂文字结构过于复杂。");
    if ("value" in node) return escapeText(node.value);
    if (!("tagName" in node) || excluded.has(node.tagName)) return "";
    if (node.tagName === "br") return "<br>";
    const math = node.attrs.find(attr => attr.name === "data-inline-math");
    if (math) return escapeText(math.value);
    const inner = node.childNodes.map(child => walk(child, depth + 1)).join("");
    const tag = tags.has(node.tagName) ? node.tagName : "span";
    const style = cleanStyle(node.attrs.find(attr => attr.name === "style")?.value ?? "");
    return "<" + tag + (style ? ' style="' + style + '"' : "") + ">" + inner + "</" + tag + ">";
  }
  return parseFragment(input).childNodes.map(node => walk(node, 0)).join("");
}

const plainText = (source: string) => proseToPlainText(richText(source)).trim();
const title = z.string().max(512).transform(plainText);
const ink = designColor("ink");
const paper = designColor("surface");
const hue = z.string().regex(color);
const face = z.string().regex(font).catch("Microsoft YaHei");
const coordinate = z.number().min(-10_000).max(10_000);
const length = z.number().min(0.01).max(10_000);
const align = z.enum(["top", "middle", "bottom"]);
const lineStyle = z.enum(["solid", "dashed", "dotted"]);
const end = z.enum(["", "arrow", "dot"]);
const position = { left: coordinate, top: coordinate };
const box = { ...position, width: length, height: length, rotate: z.number().min(-360).max(360).default(0) };
const text = {
  content: z.string().max(16_000), defaultFontName: face, defaultColor: hue.catch(ink),
  lineHeight: z.number().min(0.1).max(10).optional(),
};
const outline = z.object({ color: hue, width: length, style: lineStyle.optional() }).optional();
// z.object 默认去掉未列出的字段，包括 link、pattern、html 和媒体引用。
const element = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), ...box, ...text, fill: hue.optional(), vAlign: align.optional(), outline }),
  z.object({ type: z.literal("latex"), ...box, align: z.enum(["left", "center", "right"]).optional(),
    latex: z.string().trim().min(1).max(2000).refine(s => !/\\(?:href|url|html\w*|includegraphics)\b|<\/?[a-z][^>]*>/i.test(s)) }),
  z.object({ type: z.literal("shape"), ...box, outline, fill: hue.catch(paper), fixedRatio: z.boolean().default(false),
    viewBox: z.tuple([length, length]), path: z.string().max(8192).regex(/^[Mm][MmZzLlHhVvCcSsQqTtAaEe\d.,\s+-]+$/),
    opacity: z.number().min(0).max(1).optional(), text: z.object({ ...text, align: align.default("middle") }).optional() }),
  z.object({ type: z.literal("line"), ...position, width: length, color: hue.catch(ink), style: lineStyle.default("solid"),
    start: z.tuple([coordinate, coordinate]), end: z.tuple([coordinate, coordinate]), points: z.tuple([end, end]).default(["", ""]) }),
]);

const canvas = z.object({
  viewportSize: z.number().min(100).max(4096).default(960),
  viewportRatio: z.number().min(0.25).max(3).default(9 / 16),
  background: z.object({ type: z.literal("solid"), color: hue }).catch({ type: "solid", color: paper }),
  elements: z.array(z.unknown()).max(200),
});
const scene = z.object({
  stageId: z.string(), title, type: z.enum(["slide", "quiz", "interactive", "pbl"]), order: z.number().int(),
  content: z.object({ type: z.string(), canvas: z.unknown().optional(), questions: z.unknown().optional() }),
});
const response = z.object({
  stage: z.object({ id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/), name: title }),
  scenes: z.array(scene).min(1).max(80),
});
const quiz = z.array(z.object({ question: z.string().max(4096) })).max(40);
const theme = { fontColor: ink, backgroundColor: paper, fontName: "Microsoft YaHei", themeColors: [designColor("brand")] };

function readGenerated(raw: unknown, classroomId: string) {
  const result = response.safeParse(raw);
  if (!result.success || result.data.stage.id !== classroomId) throw new ClassroomError("课堂编号或内容格式不正确。");
  const { stage, scenes } = result.data;
  if (scenes.some(s => s.stageId !== classroomId || s.type !== s.content.type)) {
    throw new ClassroomError("课堂场景归属或类型不匹配。");
  }
  const slides: Slide[] = [];
  let remaining = 2000;
  const preview = scenes.sort((a, b) => a.order - b.order).map(({ title, type, content }, index) => {
    const lines: string[] = [];
    if (type === "quiz") {
      const questions = quiz.safeParse(content.questions);
      if (!questions.success) throw new ClassroomError("课堂自测格式不正确。");
      for (const q of questions.data) lines.push(plainText(q.question));
    }
    if (type === "slide") {
      const page = canvas.safeParse(content.canvas);
      if (!page.success) throw new ClassroomError("课堂幻灯片格式不正确。");
      remaining -= page.data.elements.length;
      if (remaining < 0) throw new ClassroomError("课堂幻灯片元素过多。");
      const elements: PPTElement[] = [];
      for (const item of page.data.elements) {
        const parsed = element.safeParse(item);
        if (!parsed.success) continue;
        const el = parsed.data;
        const block = el.type === "text" ? el : el.type === "shape" ? el.text : undefined;
        if (block) {
          block.content = richText(block.content);
          const line = proseToPlainText(block.content).trim();
          if (!line && el.type === "text") continue;
          if (line) lines.push(line);
        }
        if (el.type === "latex") lines.push(el.latex);
        elements.push({ ...el, id: "element-" + elements.length });
      }
      if (elements.length) slides.push({ ...page.data, id: "slide-" + index, theme, elements });
    }
    return { title, type, summary: lines.join("\n").slice(0, 800) };
  });
  return { preview: { title: stage.name, scenes: preview, slideCount: slides.length }, slides };
}

export function inspectGenerated(raw: unknown, classroomId: string) {
  return readGenerated(raw, classroomId).preview;
}

export async function renderGeneratedPptx(raw: unknown, classroomId: string): Promise<Blob> {
  const { slides } = readGenerated(raw, classroomId);
  if (!slides.length) throw new ClassroomError("这堂课没有可导出的幻灯片。");
  return exportPptx(slides, { fetchAsset: async () => null });
}
