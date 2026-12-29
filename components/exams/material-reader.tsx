"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, ScanText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  excerptLimit, loadMaterial, MaterialError, pageJpeg, paintPage, splitExcerpts,
  type Material, type MaterialSource,
} from "./material-loader";

type Controls = { onAppend: (text: string) => boolean; onImage?: (jpegDataUrl: string) => void; busy: boolean };
type Props = Controls & { source: MaterialSource; close: () => void };

const message = (error: unknown) => error instanceof MaterialError
  ? error.message : "读取失败，请检查文件是否完整，或换用图片、文字摘录。";

export function MaterialReader({ source, close, ...controls }: Props) {
  return (
    <section aria-label="材料阅读器" className="exam-arrive min-w-0 space-y-3 rounded-xl border border-rule bg-surface p-4 sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <FileText className="size-5 shrink-0 text-brand" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold wrap-anywhere">{source.name}</p>
          <p className="text-sm text-ink-2">在浏览器中预览。选好内容后，点「加入摘录」带回出题区。</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="关闭材料" disabled={controls.busy} onClick={close}>
          <X />
        </Button>
      </div>
      <ReaderSession source={source} {...controls} />
    </section>
  );
}

function ReaderSession({ source, ...controls }: Controls & { source: MaterialSource }) {
  const [material, setMaterial] = useState<Material>();
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadMaterial(source, signal).then(result => {
      if (!signal.aborted) setMaterial(result);
    }, err => {
      if (!signal.aborted) setError(message(err));
    });
    return () => controller.abort();
  }, [source]);
  if (error) return <p role="alert" className="text-sm text-danger">{error}</p>;
  if (!material) return <p role="status" className="text-sm text-ink-2">正在打开材料…</p>;
  return <div className="min-w-0 space-y-3">
    {material.type === "pdf" && <Stepper page={page} count={material.doc.numPages}
      label="页" go={setPage} busy={controls.busy} />}
    <MaterialPage key={page} page={page} material={material} {...controls} />
  </div>;
}

function Stepper({ page, count, label, busy, go }: {
  page: number; count: number; label: "页" | "段"; busy: boolean; go: (n: number) => void;
}) {
  return <div className="flex min-w-0 items-center justify-between gap-1">
    <Button type="button" size="icon" variant="outline" aria-label={"上一" + label}
      disabled={busy || page <= 1} onClick={() => go(page - 1)}><ChevronLeft /></Button>
    <select className="field tabular min-w-0 flex-1 text-center" aria-label={"选择第几" + label}
      value={page} disabled={busy} onChange={event => go(Number(event.target.value))}>
      {Array.from({ length: count }, (_, index) => <option key={index} value={index + 1}>第 {index + 1} / {count} {label}</option>)}
    </select>
    <Button type="button" size="icon" variant="outline" aria-label={"下一" + label}
      disabled={busy || page >= count} onClick={() => go(page + 1)}><ChevronRight /></Button>
  </div>;
}

function MaterialPage({ page, material, busy, onAppend, onImage }: Controls & { page: number; material: Material }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(false);
  const [chunks, setChunks] = useState<string[]>();
  const [index, setIndex] = useState(1);
  const [error, setError] = useState("");
  const [conversionError, setConversionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const node = canvas.current!;
    const { signal } = controller;
    paintPage(material, page, node, signal).then(text => {
      if (!signal.aborted) setChunks(splitExcerpts(text));
    }, err => {
      if (!signal.aborted) setError(message(err));
    });
    return () => {
      controller.abort();
      node.width = node.height = 1;
    };
  }, [material, page]);

  const picture = material.type !== "text";
  return <div className="min-w-0 space-y-3">
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {!error && !chunks && <p role="status" className="text-sm text-ink-2">正在读取本页…</p>}
    <div className="max-h-96 max-w-full overflow-auto rounded-md border border-rule bg-surface" hidden={!picture || !chunks}>
      <canvas ref={canvas} aria-label={"材料预览，第 " + page + " 页"} className={zoom ? "block w-[200%] max-w-none" : "block w-full"} />
    </div>
    {picture && chunks && <>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" aria-pressed={zoom}
          onClick={() => setZoom(!zoom)}>{zoom ? "恢复大小" : "放大预览"}</Button>
        {onImage && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
          try {
            setConversionError("");
            onImage(pageJpeg(canvas.current!));
          } catch (err) { setConversionError(message(err)); }
        }}><ScanText />识别本页</Button>}
      </div>
      {conversionError && <p role="alert" className="text-sm text-danger">{conversionError}</p>}
      {onImage ? <p className="text-sm text-ink-2">视觉模型将接收整页图片。请先检查并遮挡个人信息，确认后再发送。</p>
        : !chunks[0] && <p className="text-sm text-ink-2">本页没有可提取的文字。未启用视觉模型，可手动摘录或打开 OCR 导出的 TXT 文件。</p>}
    </>}
    {chunks && <>
      {chunks.length > 1 && <Stepper page={index} count={chunks.length} label="段" busy={busy} go={setIndex} />}
      <Excerpt key={index} initial={chunks[index - 1]} busy={busy} onAppend={onAppend} />
    </>}
  </div>;
}

function Excerpt({ initial, busy, onAppend }: { initial: string } & Pick<Controls, "busy" | "onAppend">) {
  const [text, setText] = useState(initial);
  const [added, setAdded] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  return <div className="space-y-2">
    <label className="block space-y-1 text-sm font-medium text-ink-2">
      <span>摘录文字</span>
      <textarea ref={field} className="field min-h-24 text-ink" rows={initial ? 5 : 3} maxLength={excerptLimit}
        value={text} placeholder="输入知识点，或粘贴识别好的笔记…" disabled={busy}
        onChange={event => { setText(event.target.value); setAdded(false); }} />
    </label>
    <p className="text-sm text-ink-2">请校对公式并去掉个人信息。选中文字可只加入选中部分，翻页前请先加入需要的内容。</p>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy || !text.trim()} onClick={() => {
        const input = field.current!;
        const chosen = text.slice(input.selectionStart, input.selectionEnd).trim();
        if (chosen || input.selectionStart === input.selectionEnd) {
          setAdded(onAppend(chosen || text.trim()));
        }
      }}>加入摘录</Button>
      <span role="status" className="tabular text-sm text-ink-2">{added ? "已选取，请核对材料区" : text.length + " / " + excerptLimit}</span>
    </div>
  </div>;
}
