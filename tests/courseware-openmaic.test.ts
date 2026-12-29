import { validateScene, validateStage, type SceneContent } from "@openmaic/dsl";
import { CLASSROOM_ZIP_FORMAT_VERSION, type ClassroomManifest } from "@openmaic/exporter/zip";
import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/courseware/[id]/openmaic/route";
import { isAdmin } from "@/lib/auth";
import { blankPage, exampleDeck, type Deck } from "@/lib/courseware";
import { getCourseware } from "@/lib/queries";
import { classroomManifest, renderClassroomZip } from "@/lib/services/courseware-openmaic";

vi.mock("@/lib/auth", () => ({ isAdmin: vi.fn() }));
vi.mock("@/lib/queries", () => ({ getCourseware: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

async function unpack(deck: Deck) {
  const zip = await JSZip.loadAsync(await (await renderClassroomZip(deck)).arrayBuffer(), { checkCRC32: true });
  expect(Object.keys(zip.files)).toEqual(["manifest.json"]);
  const text = await zip.file("manifest.json")!.async("string");
  return JSON.parse(text) as ClassroomManifest<SceneContent>;
}

describe("OpenMAIC 原生课堂包", () => {
  it("封面、讲义和简答题保持原顺序，原答与错因不写入任一场景", async () => {
    const { stage, scenes, ...meta } = await unpack(exampleDeck);
    expect(meta).toMatchObject({ formatVersion: CLASSROOM_ZIP_FORMAT_VERSION, agents: [], mediaIndex: {} });
    expect(stage.name).toBe(exampleDeck.title);
    expect(scenes.map(s => [s.order, s.type])).toEqual([
      [0, "slide"], [1, "quiz"], [2, "slide"], [3, "quiz"], [4, "quiz"],
    ]);
    expect(scenes.map(s => s.title)).toEqual([exampleDeck.title, ...exampleDeck.pages.map(p => p.heading)]);
    // 导入时 OpenMAIC 会为课程和场景分配新 ID，按此形状，用官方校验器检查兼容性。
    expect(validateStage({ ...stage, id: "demo" })).toEqual({ valid: true });
    for (const s of scenes) {
      expect(validateScene({ ...s, id: "demo-" + s.order, stageId: "demo" })).toEqual({ valid: true });
    }
    expect(scenes[1].content).toEqual({ type: "quiz", questions: [{
      id: "question-1", type: "short_answer", question: exampleDeck.pages[0].body,
      answer: [exampleDeck.pages[0].answer], hasAnswer: true,
    }] });
    expect(JSON.stringify(scenes)).not.toContain(exampleDeck.pages[0].wrong);
    expect(JSON.stringify(scenes)).not.toContain(exampleDeck.pages[0].cause);
  });

  it("纯讲义仅生成幻灯片，富文本转义且不加载外部资源，备注保留原始纯文本", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const body = 'x < y & <img src="https://example.org/photo">\n第二行';
    const manifest = await unpack({ title: "示例", pages: [{ ...blankPage, heading: "读图", body }] });
    expect(fetcher).not.toHaveBeenCalled();
    expect(manifest.scenes.map(s => s.type)).toEqual(["slide", "slide"]);
    const { content } = manifest.scenes[1];
    if (content.type !== "slide") throw new Error("缺少讲义");
    expect(content.canvas.script).toBe(body);
    expect(content.canvas.elements.every(e => e.type === "text")).toBe(true);
    const element = content.canvas.elements.find(e => e.id === "body");
    if (element?.type !== "text") throw new Error("缺少正文");
    expect(element.content).toContain("x &lt; y &amp; &lt;img");
    expect(element.content).not.toContain("<img");
    expect(element.content).toContain("第二行");
  });

  it("拒绝空白、超长和超页数的内容，导出时只选取允许的字段", async () => {
    const page = { ...blankPage, heading: "复习", body: "1 + 1", note: "示例内部批注" };
    const deck = { title: "示例", pages: [page], source: "示例内部材料" };
    expect(JSON.stringify(await unpack(deck))).not.toContain("示例内部");
    for (const pages of [[], [{ ...page, body: "  " }], [{ ...page, answer: "答".repeat(161) }], Array(13).fill(page)]) {
      await expect(classroomManifest({ ...deck, pages })).rejects.toThrow();
    }
  });

  it("仅教务可下载，拒绝非常规编号，下载头限制缓存并保留双扩展名", async () => {
    const request = (id: string) => GET(new Request("https://example.org"), { params: Promise.resolve({ id }) });
    vi.mocked(isAdmin).mockResolvedValueOnce(false).mockResolvedValue(true);
    expect((await request("1")).status).toBe(403);
    expect((await request("1e0")).status).toBe(404);
    expect(getCourseware).not.toHaveBeenCalled();
    expect((await request("2")).status).toBe(404);
    vi.mocked(getCourseware).mockReturnValueOnce({
      id: 1, deck: exampleDeck, lessonId: 0, published: false, jobId: "example-job",
    });
    const response = await request("1");
    expect(getCourseware).toHaveBeenLastCalledWith(1, true);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;.*\.maic\.zip$/);
    const file = await JSZip.loadAsync(await response.arrayBuffer());
    expect(await file.file("manifest.json")!.async("string")).not.toContain("example-job");
  });
});
