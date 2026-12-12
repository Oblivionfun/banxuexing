import JSZip from "jszip";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classroomRequirement, deckSchema, exampleDeck, lessonPrompt, outlineFromText, prepareSource, slidePages } from "@/lib/courseware";
import { readClassroom, submitClassroom } from "@/lib/openmaic";
import { renderDeck } from "@/lib/services/courseware-pptx";

const cloud = { mode: "cloud", code: "sample" } as const;
afterEach(() => vi.unstubAllGlobals());

describe("课件审核与排版", () => {
  it("换行、长行和超出上限的材料不会悄悄丢失", () => {
    expect(outlineFromText("  ")).toBeNull();
    expect(outlineFromText("题目\r\n" + "例".repeat(141))?.pages).toHaveLength(3);
    expect(outlineFromText("题目\n".repeat(13))).toBeNull();
    expect(lessonPrompt("复习勾股定理")).toContain("复习勾股定理");
    expect(deckSchema.safeParse({ title: "", pages: [] }).success).toBe(false);
    expect(deckSchema.safeParse({ title: "错题", pages: [{ heading: "例", body: "一\n".repeat(8), answer: "" }] }).success).toBe(false);
    expect(deckSchema.parse(exampleDeck)).toEqual(exampleDeck);
    expect(deckSchema.safeParse({ title: "错题", pages: [{ heading: "例", body: "3x = 6", answer: "", wrong: "x = 3" }] }).success).toBe(false);
    expect(deckSchema.safeParse({ title: "错题", pages: [{ heading: "例", body: "3x = 6", answer: "x = 2", wrong: "x = 3", cause: "漏除以 3" }] }).success).toBe(true);
  });

  it("删除变式后网页、课堂要求和可编辑 PPTX 都不保留该题", async () => {
    const deck = { ...exampleDeck, pages: exampleDeck.pages.slice(0, -1) };
    expect(slidePages(deck)).toHaveLength(6);
    expect(classroomRequirement(deck)).toContain("学生原答：3x = 9 − 6，右边没有加 6");
    expect(classroomRequirement(deck)).not.toContain("负系数");
    const zip = await JSZip.loadAsync(await (await renderDeck(deck)).arrayBuffer());
    const slides = zip.file(/^ppt\/slides\/slide\d+\.xml$/);
    expect(slides).toHaveLength(6);
    const text = (await Promise.all(slides.map((s) => s.async("string")))).join("");
    expect(text).toContain("<a:t>");
    expect(text).toContain("x = 7");
    expect(text).toContain("学生原答");
    expect(text).toContain("3x = 9 − 6");
    expect(text).not.toContain("负系数");
  });

  it("材料中的标签只能作为文本，不能引入外链和图片", async () => {
    const deck = { title: "测试", pages: [{ heading: "例", body: 'x < y & <img src="https://example.org">', answer: "", wrong: "", cause: "" }] };
    const zip = await JSZip.loadAsync(await (await renderDeck(deck)).arrayBuffer());
    expect(await zip.file("ppt/slides/slide2.xml")?.async("string")).toContain("&lt;img");
    expect(await zip.file("ppt/slides/_rels/slide2.xml.rels")?.async("string")).not.toContain("example.org");
  });
});

describe("OpenMAIC 云端契约（模拟响应）", () => {
  it("同一凭据提交和查询，只发送 requirement，忽略响应内给出的外部地址", async () => {
    const mock = vi.fn().mockResolvedValueOnce(Response.json({ jobId: "run-1", pollUrl: "https://example.org" }, { status: 202 }))
      .mockResolvedValueOnce(Response.json({ status: "running" }))
      .mockResolvedValueOnce(Response.json({ status: "succeeded", result: { classroomId: "room1", warning: "缺少音频", url: "https://example.org" } }));
    vi.stubGlobal("fetch", mock);
    const id = await submitClassroom(cloud, exampleDeck);
    expect(JSON.parse(mock.mock.calls[0][1].body)).toEqual({ requirement: classroomRequirement(exampleDeck) });
    expect((await readClassroom(cloud, id)).status).toBe("running");
    expect(await readClassroom(cloud, id)).toMatchObject({ url: "https://open.maic.chat/classroom/room1", warning: "缺少音频" });
    expect(mock.mock.calls[1][0]).toBe("https://open.maic.chat/api/generate-classroom/run-1");
    for (const [, options] of mock.mock.calls) expect(options.headers.get("Authorization")).toBe("Bearer sample");
  });
  it("拒绝非法任务编号和无效凭证，未完成时不伪造课堂链接", async () => {
    const mock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ status: "failed" }));
    vi.stubGlobal("fetch", mock);
    await expect(readClassroom(cloud, "../")).rejects.toThrow();
    expect(mock).not.toHaveBeenCalled();
    await expect(submitClassroom(cloud, exampleDeck)).rejects.toThrow("访问码");
    expect((await readClassroom(cloud, "run1")).url).toBe("");
  });
});

it("同机模式使用固定所有者和站点 Cookie，禁用 Bearer", async () => {
  const mock = vi.fn().mockResolvedValueOnce(new Response(null, { headers: { "Set-Cookie": "openmaic_access=value; HttpOnly" } }))
    .mockResolvedValueOnce(Response.json({ status: "succeeded", result: { classroomId: "local1" } }));
  vi.stubGlobal("fetch", mock);
  const job = await readClassroom({ mode: "local", port: 3320, code: "example" }, "run-2");
  expect(mock.mock.calls[0][0]).toBe("http://127.0.0.1:3320/api/access-code/verify");
  expect(mock.mock.calls[1][1].headers.get("Cookie")).toBe("openmaic_access=value");
  expect(mock.mock.calls[1][1].headers.has("Authorization")).toBe(false);
  expect(job).toMatchObject({ classroomId: "local1", url: "" });
});

it("带入课程时过滤常见身份信息，保留数学表达式", () => {
  expect(prepareSource("示例甲 138 0000 0000 a@example.org https://example.org/s/test，x=3", ["", "示例甲"]))
    .toBe("〔姓名〕 〔手机〕 〔邮箱〕 〔链接〕，x=3");
});
