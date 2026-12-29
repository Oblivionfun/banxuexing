import type { PDFDocumentProxy } from "pdfjs-dist";

export type MaterialAsset = { id: string; name: string; kind: string };
export type MaterialSource = File | MaterialAsset;
export type Material =
  | { type: "pdf"; doc: PDFDocumentProxy }
  | { type: "image"; blob: Blob }
  | { type: "text"; text: string };

export class MaterialError extends Error {}
const fileLimit = 32 * 1024 * 1024;
const maxEdge = 1800;
const imagePixels = 36_000_000;

function checkSize(size: number) {
  if (size > fileLimit) throw new MaterialError("单份材料最大 32 MB，请压缩或拆分后再试。");
}

async function readBytes(source: MaterialSource, signal: AbortSignal) {
  if (source instanceof File) {
    checkSize(source.size);
    return new Uint8Array(await source.arrayBuffer());
  }
  if (!/^[\w-]{1,100}$/.test(source.id)) throw new MaterialError("附件编号无效。");
  const response = await fetch("/api/files/" + encodeURIComponent(source.id), {
    signal, credentials: "same-origin", cache: "no-store", redirect: "error",
  });
  if (!response.ok || !response.body) throw new MaterialError("无法读取档案附件，请确认文件仍在并重新登录。");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    checkSize(Number(response.headers.get("Content-Length")));
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      checkSize(length);
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

// 解码前核对图片尺寸，避免高压缩率超大图占满移动设备内存。
export function imageType(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  function checked(type: string, width: number, height: number) {
    if (!width || !height || width * height > imagePixels || Math.max(width, height) > 20000) {
      throw new MaterialError("请先将图片缩小至 3600 万像素以内，长边不超过 20000 像素。");
    }
    return type;
  }
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) {
    return checked("image/png", view.getUint32(16), view.getUint32(20));
  }
  if (bytes[0] !== 255 || bytes[1] !== 216) return;
  let at = 2;
  while (at < bytes.length && bytes[at] === 255) {
    while (bytes[at] === 255) at++;
    const code = bytes[at++];
    if (code === 218 || code === 217 || at + 2 > bytes.length) break;
    const length = view.getUint16(at);
    if (length < 2 || at + length > bytes.length) break;
    if ([192, 193, 194].includes(code) && length >= 8) {
      return checked("image/jpeg", view.getUint16(at + 5), view.getUint16(at + 3));
    }
    at += length;
  }
  throw new MaterialError("无法读取这张 JPEG 图片，请重新导出。");
}

export async function loadMaterial(source: MaterialSource, signal: AbortSignal): Promise<Material> {
  const bytes = await readBytes(source, signal);
  signal.throwIfAborted();
  if (!bytes.length) throw new MaterialError("文件为空，请重新选择。");
  const image = imageType(bytes);
  if (image) return { type: "image", blob: new Blob([bytes], { type: image }) };
  if (new TextDecoder().decode(bytes.subarray(0, 1024)).includes("%PDF-")) {
    const pdf = await import("pdfjs-dist");
    signal.throwIfAborted();
    // 只在同步创建任务时设置这个模块的 worker URL。页面切换不会改动其他阅读器的配置。
    const previous = pdf.GlobalWorkerOptions.workerSrc;
    const task = (() => {
      pdf.GlobalWorkerOptions.workerSrc = "/api/admin/pdf-worker";
      try {
        return pdf.getDocument({
          data: bytes, maxImageSize: imagePixels, disableWorkerRendering: true,
          useWorkerFetch: false, useWasm: false, canvasMaxAreaInBytes: 48_000_000,
        });
      } finally {
        pdf.GlobalWorkerOptions.workerSrc = previous;
      }
    })();
    const dispose = () => { void task.destroy().catch(() => {}); };
    signal.addEventListener("abort", dispose, { once: true });
    try {
      const doc = await task.promise;
      if (doc.numPages < 1 || doc.numPages > 500) throw new MaterialError("单次最多读取 500 页，请拆分 PDF。");
      return { type: "pdf", doc };
    } catch (error) {
      signal.removeEventListener("abort", dispose);
      if (!signal.aborted) dispose();
      if (error instanceof MaterialError) throw error;
      throw new MaterialError("无法打开 PDF，请使用未加密的完整文件，或改用图片。");
    }
  }
  if (!/\.(txt|md)$/i.test(source.name)) throw new MaterialError("请选择 PDF、JPEG、PNG、TXT 或 MD 文件。");
  if (bytes.length > 512 * 1024) throw new MaterialError("文本最多 512 KB，请先拆分材料。");
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim();
    if (text && !text.includes("\0")) return { type: "text", text };
  } catch { /* 无效编码与空文件均在下方提示。 */ }
  throw new MaterialError("请提供有正文的 UTF-8 纯文本文件。");
}

export async function paintPage(material: Material, pageNo: number, canvas: HTMLCanvasElement, signal: AbortSignal) {
  if (material.type === "text") return material.text;
  if (material.type === "image") {
    const bitmap = await createImageBitmap(material.blob);
    try {
      signal.throwIfAborted();
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d")!;
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return "";
    } finally {
      bitmap.close();
    }
  }
  const page = await material.doc.getPage(pageNo);
  signal.throwIfAborted();
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxEdge / Math.max(base.width, base.height) });
  if (!(viewport.width >= 1 && viewport.height >= 1 && viewport.width <= maxEdge + 1 && viewport.height <= maxEdge + 1)) {
    throw new MaterialError("该页尺寸无效，请换一页。");
  }
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const render = page.render({ canvas, viewport });
  const stop = () => render.cancel();
  signal.addEventListener("abort", stop, { once: true });
  try {
    await render.promise;
    signal.throwIfAborted();
    const content = await page.getTextContent().catch(() => null);
    const parts: string[] = [];
    let length = 0;
    for (const part of content?.items ?? []) {
      if (!("str" in part)) continue;
      length += part.str.length + 1;
      if (length > 120000) throw new MaterialError("该页文字过长，请先选取部分内容另存文本导入。");
      parts.push(part.str, part.hasEOL ? "\n" : "");
    }
    return parts.join("").trim();
  } finally {
    signal.removeEventListener("abort", stop);
    page.cleanup();
  }
}

export function pageJpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.9, 0.75, 0.56, 0.38]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.startsWith("data:image/jpeg;base64,") && data.length <= 1_300_000) return data;
  }
  if (Math.max(canvas.width, canvas.height) <= 900) throw new MaterialError("图片压缩失败，请换用小图。");
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.floor(canvas.width / 2));
  small.height = Math.max(1, Math.floor(canvas.height / 2));
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  return pageJpeg(small);
}

export const excerptLimit = 4000;
export function splitExcerpts(text: string) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > excerptLimit) {
    const block = rest.slice(0, excerptLimit);
    const stop = Math.max(block.lastIndexOf("\n"), block.lastIndexOf("。"));
    const end = stop > excerptLimit / 2 ? stop + 1 : /[\uD800-\uDBFF]$/.test(block) ? block.length - 1 : block.length;
    chunks.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trimStart();
  }
  if (rest || !chunks.length) chunks.push(rest);
  return chunks;
}
