"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileUp, ScanText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  excerptLimit, loadMaterial, MaterialError, pageJpeg, paintPage, splitExcerpts,
  type Material, type MaterialAsset, type MaterialSource,
} from "./material-loader";

type Controls = { onAppend: (text: string) => void; onImage?: (jpegDataUrl: string) => void; busy: boolean };
type Props = Controls & { assets: MaterialAsset[] };

const message = (error: unknown) => error instanceof MaterialError
  ? error.message : "读取失败，请检查文件是否完整，或换用图片、文字摘录。";

export function MaterialReader({ assets, ...controls }: Props) {
  const [opened, setOpened] = useState<{ source: MaterialSource; key: number } | null>(null);
  const serial = useRef(0);
  const select = (source: MaterialSource) => setOpened({ source, key: ++serial.current });
  const archiveId = opened && "id" in opened.source ? opened.source.id : "";
  const available = !archiveId || assets.some(a => a.id === archiveId);
  return <section aria-label="材料阅读器" className="min-w-0 space-y-3 rounded-lg border border-rule bg-paper p-3">
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-rule-strong bg-surface px-3 font-medium focus-within:ring-2 focus-within:ring-brand">
        <FileUp className="size-4" aria-hidden />打开本机材料
        <input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.txt,.md" disabled={controls.busy}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) select(file);
          }} />
      </label>
      {assets.length > 0 && <select aria-label="打开档案附件" disabled={controls.busy}
        value={available ? archiveId : ""} className="field min-w-0 max-w-full flex-1 basis-48"
        onChange={event => {
          const asset = assets.find(item => item.id === event.target.value);
          if (asset) select(asset);
          else setOpened(null);
        }}>
        <option value="">选择档案附件（{assets.length}）</option>
        {assets.map((item, i) => <option key={item.id} value={item.id}>{i + 1} · {item.name}</option>)}
      </select>}
    </div>
    <p className="text-sm text-ink-2">支持 PDF、JPG、PNG 或已识别的 TXT、MD 文字。仅在浏览器预览，不自动上传。</p>
    {opened && available && <div className="min-w-0 border-t border-rule pt-2">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="min-w-0 font-medium wrap-anywhere">{opened.source.name}</p>
        <Button type="button" variant="ghost" size="icon" aria-label="关闭材料" onClick={() => setOpened(null)}>
          <X />
        </Button>
      </div>
      <ReaderSession key={opened.key} source={opened.source} {...controls} />
    </div>}
  </section>;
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
          onAppend(chosen || text.trim());
          setAdded(true);
        }
      }}>加入摘录</Button>
      <span role="status" className="tabular text-sm text-ink-2">{added ? "已选取，请核对材料区" : text.length + " / " + excerptLimit}</span>
    </div>
  </div>;
}
