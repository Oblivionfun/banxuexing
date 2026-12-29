import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { PPTTextElement, Slide } from "@openmaic/dsl";
import { exportPptx } from "@openmaic/exporter/pptx";
import { type Deck, slidePages } from "@/lib/courseware";

// Office 和独立课堂不读取本站 CSS 变量，共用设计规范里的颜色表。
const design = readFileSync(path.join(process.cwd(), "DESIGN.md"), "utf8");
const tokens = new Map(Array.from(design.matchAll(/^  ([\w-]+): "(#[a-f0-9]{6})"/gim), m => [m[1], m[2]]));

export function designColor(name: string) {
  const color = tokens.get(name);
  if (!color) throw new Error("缺少设计色 " + name);
  return color;
}

function box(id: string, text: string, top: number, height: number, size: number, color: string): PPTTextElement {
  const safe = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const content = safe.split(/\r?\n/).map(line =>
    `<p><span style="font-size: ${size}px; color: ${color}">${line}</span></p>`).join("");
  return { type: "text", id, left: 56, top, width: 848, height, rotate: 0, lineHeight: 1.25,
    content, defaultColor: color, defaultFontName: "Microsoft YaHei" };
}

export function buildSlides(pages: ReturnType<typeof slidePages>): Slide[] {
  const colors = { paper: designColor("paper"), ink: designColor("ink"), brand: designColor("brand"), white: designColor("surface") };
  return pages.map(({ label, heading, body, cover }, index) => {
    const backgroundColor = cover ? colors.brand : colors.paper;
    const accent = cover ? colors.white : colors.brand;
    return {
      id: "slide-" + index, viewportSize: 960, viewportRatio: 9 / 16,
      theme: { fontName: "Microsoft YaHei", fontColor: accent, backgroundColor, themeColors: [colors.brand] },
      background: { type: "solid", color: backgroundColor },
      elements: [
        box("label", label, 28, 55, 20, accent),
        box("heading", heading, cover ? 168 : 90, cover ? 200 : 72,
          cover ? (heading.length > 30 ? 42 : 50) : 32, accent),
        ...(body ? [box("body", body, 176, 274, 25, colors.ink)] : []),
        box("footer", `伴学星      /      ${index + 1}   —   ${pages.length}`, 466, 52, 17, accent),
      ],
    };
  });
}

export async function renderDeck(deck: Deck) {
  return exportPptx(buildSlides(slidePages(deck)), { fetchAsset: async () => null });
}
