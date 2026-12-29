import { afterEach, expect, it, vi } from "vitest";
import { imageType, loadMaterial, MaterialError, pageJpeg, splitExcerpts } from "@/components/exams/material-loader";

afterEach(() => vi.unstubAllGlobals());

it("按自然段切分材料，长段不切断非 BMP 字符", () => {
  const start = "甲".repeat(2300);
  expect(splitExcerpts(start + "\n" + start)).toEqual([start, start]);
  const long = "字".repeat(3999) + "𠮷" + "末";
  expect(splitExcerpts(long)).toEqual(["字".repeat(3999), "𠮷末"]);
  expect(splitExcerpts("")).toEqual([""]);
});

it("只读本机 UTF-8 文本，拒绝错误编码、过长文件和取消后的任务", async () => {
  const signal = new AbortController().signal;
  expect(await loadMaterial(new File([" 示例摘录 "], "例.MD"), signal)).toEqual({ type: "text", text: "示例摘录" });
  await expect(loadMaterial(new File([new Uint8Array([255])], "例.txt"), signal)).rejects.toThrow(/UTF-8/);
  await expect(loadMaterial(new File(["字".repeat(180000)], "例.txt"), signal)).rejects.toThrow(/512/);
  await expect(loadMaterial(new File(["<svg />"], "例.jpg"), signal)).rejects.toThrow(MaterialError);
  await expect(loadMaterial(new File(["示例"], "例.txt"), AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
});

it("只使用附件编号构造同源地址，拒绝路径穿越并检查下载体积", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(new Response("笔记"))
    .mockResolvedValueOnce(new Response("太大", { headers: { "Content-Length": "50000000" } }));
  vi.stubGlobal("fetch", request);
  const signal = new AbortController().signal;
  const asset = { id: "m-1", name: "材料.txt", kind: "doc" };
  await expect(loadMaterial({ ...asset, id: "../admin" }, signal)).rejects.toThrow(MaterialError);
  expect(request).not.toHaveBeenCalled();
  await expect(loadMaterial(asset, signal)).resolves.toEqual({ type: "text", text: "笔记" });
  expect(request).toHaveBeenCalledWith("/api/files/m-1", expect.objectContaining({ credentials: "same-origin", signal }));
  await expect(loadMaterial(asset, signal)).rejects.toThrow(/32 MB/);
});

it("图片签名和像素检查不依靠扩展名，非法尺寸终止解码", () => {
  const png = new Uint8Array(24);
  png.set([137,80,78,71,13,10,26,10]);
  const view = new DataView(png.buffer);
  view.setUint32(16, 1000);
  view.setUint32(20, 1500);
  expect(imageType(png)).toBe("image/png");
  view.setUint32(16, 65000);
  expect(() => imageType(png)).toThrow(MaterialError);
  expect(imageType(new Uint8Array([255,216,255,194,0,8,8,0,100,0,100,1]))).toBe("image/jpeg");
  expect(() => imageType(new Uint8Array([255,216,255,194,0,5]))).toThrow(MaterialError);
});

it("视觉模型只接收不超过限制的 JPEG", () => {
  const prefix = "data:image/jpeg;base64,";
  const toDataURL = vi.fn().mockReturnValueOnce(prefix + "x".repeat(1_300_000)).mockReturnValueOnce(prefix + "ok");
  const canvas = { width: 500, height: 400, toDataURL } as unknown as HTMLCanvasElement;
  expect(pageJpeg(canvas)).toBe(prefix + "ok");
  expect(toDataURL).toHaveBeenCalledTimes(2);
  toDataURL.mockReturnValue("data:image/png;base64,ok");
  expect(() => pageJpeg(canvas)).toThrow(MaterialError);
});
