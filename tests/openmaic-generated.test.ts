import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { ClassroomError } from "@/lib/openmaic";
import { inspectGenerated, renderGeneratedPptx } from "@/lib/services/openmaic-generated";

const stage = { id: "example-1", name: "<b>示例课</b>" };
const stageId = stage.id;
const box = { id: "t", left: 96, top: 48, width: 480, height: 80, rotate: 0 };
const quiz = {
  stageId, order: 1, type: "quiz", title: "小测",
  content: { type: "quiz", questions: [{ question: "<em>求值</em> x &lt; 4", answer: ["不应出现"], analysis: "不应出现" }] },
};
function slide(elements: unknown[], order = 0) {
  return {
    stageId, order, type: "slide", title: "讲义", actions: [{ speech: "不应出现" }],
    content: { type: "slide", canvas: {
      viewportSize: 960, viewportRatio: 9 / 16, elements, script: "不应出现",
      background: { type: "image", image: { src: "https://asset.invalid/bg" } },
    } },
  };
}
const text = {
  ...box, type: "text", link: { type: "web", target: "https://asset.invalid/link" },
  content: '<p style="font-size:32px;href:https://asset.invalid/css">例题 &amp; 证明</p>' +
    '<a href="javascript:bad()">解法</a><span data-inline-math="a^2">不应出现</span>' +
    '<script>不应出现</script><style>不应出现</style><iframe src="https://asset.invalid/">不应出现</iframe>',
};
const formula = { ...box, id: "m", type: "latex", top: 200, latex: "\\frac{1}{2}", html: "不应出现" };
const generated = { stage, scenes: [
  quiz,
  slide([
    text, formula,
    { ...box, type: "image", src: "https://asset.invalid/image" },
    { ...box, type: "video", src: "file:///不应出现" },
    { ...box, type: "text", width: Infinity, content: "不应出现" },
    { ...formula, latex: "\\href{https://asset.invalid}{不应出现}" },
  ]),
  { stageId, order: 2, type: "interactive", title: "演示", content: { type: "interactive", html: "不应出现" } },
] };

describe("OpenMAIC 同机生成的课堂", () => {
  it("按课堂顺序预览正文和题干，忽略答案、脚本、讲者备注和资源", () => {
    const input = structuredClone(generated);
    expect(inspectGenerated(input, stageId)).toEqual({
      title: "示例课", slideCount: 1, scenes: [
        { title: "讲义", type: "slide", summary: "例题 & 证明\n解法a^2\n\\frac{1}{2}" },
        { title: "小测", type: "quiz", summary: "求值 x < 4" },
        { title: "演示", type: "interactive", summary: "" },
      ],
    });
    expect(input).toEqual(generated);
    const long = slide([{ ...text, content: "题".repeat(1000) }]);
    expect(inspectGenerated({ stage, scenes: [long] }, stageId).scenes[0].summary).toBe("题".repeat(800));
  });

  it("从官方导出器输出可编辑文字和公式，保留原坐标及字号，无媒体或外部链接", async () => {
    const fetch = vi.fn(() => { throw new Error("不允许访问网络"); });
    vi.stubGlobal("fetch", fetch);
    try {
      const blob = await renderGeneratedPptx(generated, stageId);
      const zip = await JSZip.loadAsync(await blob.arrayBuffer());
      const slides = zip.file(/^ppt\/slides\/slide\d+\.xml$/);
      expect(slides).toHaveLength(1);
      const xml = await slides[0].async("text");
      expect(xml).toContain("例题 &amp; 证明");
      expect(xml).toContain('sz="2400"');
      expect(xml).toContain('x="914400" y="457200"');
      expect(xml).toContain("<m:oMath");
      expect(xml).toContain("<m:f>");
      const files = await Promise.all(zip.file(/\.(xml|rels)$/).map(file => file.async("text")));
      expect(files.join("")).not.toMatch(/不应出现|asset\.invalid|javascript:|TargetMode="External"|hlinkClick/);
      expect(zip.file(/^ppt\/media\/.+/)).toEqual([]);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("过滤无有效元素的页面，没有幻灯片时不生成空文件", async () => {
    const raw = { stage, scenes: [quiz, slide([{ ...box, type: "audio", src: "https://asset.invalid/" }])] };
    expect(inspectGenerated(raw, stageId).slideCount).toBe(0);
    await expect(renderGeneratedPptx(raw, stageId)).rejects.toThrow("没有可导出的幻灯片");
  });

  it("拒绝其他课堂、场景类型错配、异常格式和超出限制的课堂", async () => {
    for (const input of [
      null, { stage: { ...stage, id: "other" }, scenes: [quiz] },
      { stage, scenes: [slide([text]), { ...quiz, stageId: "other" }] },
      { stage, scenes: [{ ...quiz, type: "pbl" }] },
      { stage, scenes: [slide([text]), ...Array(80).fill(quiz)] },
      { stage, scenes: [slide(Array(201).fill(text))] },
      { stage, scenes: [slide([{ ...text, content: "<div>".repeat(40) }])] },
    ]) {
      expect(() => inspectGenerated(input, stageId)).toThrow(ClassroomError);
      await expect(renderGeneratedPptx(input, stageId)).rejects.toThrow(ClassroomError);
    }
  });
});
