"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import {
  ArrowDown, ArrowRight, ArrowUpRight, BookOpenText, ChartNoAxesCombined, FilePenLine,
  FolderOpen, LoaderCircle, Paperclip, Shapes, SlidersHorizontal, Trash2, UploadCloud, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MaterialReader } from "@/components/exams/material-reader";
import type { MaterialSource } from "@/components/exams/material-loader";
import { VectorLab } from "@/components/exams/vector-lab";
import { readExamMaterials, requestExamDraft } from "@/app/admin/exam-actions";
import { sampleNotes, parseCoordinates, vectorFocus, type Exam, type ExamRequest, type Diagram, type Explanation } from "@/lib/exam";
import { buildVectorExam } from "@/lib/exam-build";
import type { CatalogItem, SourceAsset } from "@/lib/services/exam";
import { Draft } from "./draft";
import { Teaching } from "./teaching";
import { GenerationStatus, ReviewRequest, type Mode, type Model, type Request } from "./generation";
import { ArchivePicker, Library } from "./library";
import { StudioHeading } from "./studio-heading";
import "./studio.css";

type Props = {
  model: Model;
  catalog: CatalogItem[];
  chosen: string[];
  practice?: "vector" | "ai";
  initial?: { text: string; assets: SourceAsset[]; focus?: string[] };
  savedCount: number;
  children: ReactNode;
};
type Result =
  | { kind: "explain"; explanation: Explanation }
  | { kind: "paper"; paper: Exam; reason: string }
  | { kind: "diagram"; diagram: Diagram };

const tools = [
  { mode: "ai", title: "各科出题", Icon: FilePenLine },
  { mode: "explain", title: "分步解题", Icon: BookOpenText },
  { mode: "vector", title: "向量专项", Icon: Shapes },
  { mode: "diagram", title: "坐标演示", Icon: ChartNoAxesCombined },
] as const;
const suggestions = [
  ["错题变式", "围绕材料中的易错点变换条件，考查同一知识点。"],
  ["联系实际", "多设置生活情境，侧重知识迁移与应用。"],
  ["由浅入深", "从概念辨析开始，逐步过渡到多步骤的综合题。"],
];
const prompts = {
  ai: "粘贴课堂反馈、笔记或习题，也可以直接拖入文件…",
  explain: "输入一道题，查看解题思路、推导过程和检验方法…",
  vector: "输入平面向量的学习内容，例如坐标加减、模长和共线…",
  diagram: "输入两个整数坐标点，例如 A(-2,1)，B(4,-3)，求线段 AB 的中点。",
};

function reveal(node: HTMLElement | null) {
  if (!node) return;
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

export function ExamStudio({ catalog, model, initial, chosen, practice, savedCount, children }: Props) {
  const [included, include] = useState(chosen);
  const [source, setSource] = useState(initial?.text ?? "");
  const [assets, setAssets] = useState(initial?.assets ?? []);
  const [mode, choose] = useState<Mode>(practice ?? (model.model ? "ai" : "vector"));
  const [level, setLevel] = useState<Exam["level"]>("提高");
  const [preferences, showPreferences] = useState(false);
  const [emphasis, setEmphasis] = useState("");
  const [result, setResult] = useState<Result>();
  const [revision, bump] = useState(0);
  const [pending, setPending] = useState<ExamRequest["mode"] | "archive">();
  const [error, report] = useState("");
  const [notice, tell] = useState(practice ? "已带入失分题和训练重点，未带入分数、答案或教务备注。" : "");
  const [dragging, drag] = useState(false);
  const [picker, setPicker] = useState(false);
  const [request, review] = useState<Request>();
  const [opened, setOpened] = useState<{ source: MaterialSource; key: number }>();
  const serial = useRef(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const active = mode === "guided" ? "vector" : mode;
  const paper = mode !== "diagram" && mode !== "explain";
  const busy = !!pending;
  const available = mode === "vector" || mode === "diagram" || !!model.model;
  const focus = initial?.text === source && initial.focus ? initial.focus : vectorFocus(source);
  const tooLong = source.length > 12000;
  const canGenerate = !busy && available && !tooLong && !!source.trim();
  const title = mode === "diagram" ? "画出坐标图" : mode === "explain" ? "拆解这道题"
    : result?.kind === "paper" ? "重新组卷" : "生成专项卷";

  function clearMessages() {
    report("");
    tell("");
  }
  function preview(file?: MaterialSource) {
    if (busy) return;
    clearMessages();
    setOpened(file ? { source: file, key: ++serial.current } : undefined);
    if (file) requestAnimationFrame(() => reveal(reader.current));
  }
  function accept(files: FileList) {
    drag(false);
    if (busy || !files.length) return;
    if (files.length > 1) return report("每次请打开一份文件。加入摘录后，可以继续添加下一份。");
    preview(files[0]);
  }
  function append(text: string) {
    const next = [source, text].filter(Boolean).join("\n\n");
    if (next.length > 12000) {
      report("合并后超过 12000 字，请精简材料或只选取一段文字。");
      return false;
    }
    report("");
    setSource(next);
    tell("已加入摘录，可继续选页或返回材料区核对。");
    return true;
  }
  async function add(keys: string[]) {
    if (busy || !keys.length) return;
    clearMessages();
    setPending("archive");
    try {
      const { result: found, error: problem } = await readExamMaterials(keys);
      if (!found) return report(problem ?? "未找到材料。");
      if (!append(found.text)) return;
      include([...included, ...keys]);
      setAssets([...new Map([...assets, ...found.assets].map((a) => [a.id, a])).values()]);
      setPicker(false);
      tell("已加入 " + keys.length + " 份记录。" + (found.assets.length ? "请从档案附件中选页摘录。" : ""));
      requestAnimationFrame(() => reveal(input.current));
    } catch {
      report("读取失败，请重新选择材料。");
    } finally {
      setPending(undefined);
    }
  }
  function display(value: Result) {
    setResult(value);
    bump((n) => n + 1);
    requestAnimationFrame(() => reveal(output.current));
  }
  async function run(task: Request) {
    review(undefined);
    clearMessages();
    const { action } = task;
    if (action === "sample" || action === "clear") {
      setSource(action === "sample" ? sampleNotes : "");
      setEmphasis("");
      showPreferences(false);
      setOpened(undefined);
      setAssets([]);
      include([]);
      if (action === "sample") {
        choose("vector");
        tell("已载入两次课的匿名示例，不会写入档案。");
      }
      requestAnimationFrame(() => input.current?.focus());
      return;
    }
    if (action === "diagram") {
      const diagram = parseCoordinates(source);
      if (diagram) display({ kind: "diagram", diagram });
      else report("请输入两个整数坐标点，每个坐标须在 −8 到 8 之间。");
      return;
    }
    if (action === "vector") {
      try {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        display({
          kind: "paper",
          paper: buildVectorExam(seed, level, focus),
          reason: "本地组卷 · " + (focus.length ? "加练 " + focus.slice(0, 3).join("、") : "覆盖基础考点") + "。",
        });
      } catch {
        report("参数未通过校验，请换一组重试。");
      }
      return;
    }
    setPending(action);
    try {
      const { draft, error: problem } = await requestExamDraft({
        source: action === "vision" ? "仅摘录当前教学资料页。" : source,
        emphasis: action === "ai" && emphasis.trim() ? emphasis.trim() : undefined,
        mode: action,
        level,
        confirm: true,
        image: "image" in task ? task.image : undefined,
      });
      if (!draft) return report(problem ?? "生成失败，请再试。");
      if (draft.kind === "notes") append(draft.notes);
      else display(draft);
    } catch {
      report("连接中断，材料和上一版草稿已保留。请重试。");
    } finally {
      setPending(undefined);
    }
  }
  function generate() {
    if (!canGenerate || request) return;
    clearMessages();
    if (active === "vector" && !/向量|基底|共线|模长|定比分点|平行四边形/.test(source)) {
      report("向量专项需要平面向量材料。其他专题请切换到「各科出题」。");
      return;
    }
    if (result?.kind === "paper" || (mode !== "vector" && mode !== "diagram")) review({ action: mode });
    else void run({ action: mode });
  }
  function openArchive() {
    clearMessages();
    setPicker(true);
  }
  const library = { catalog, included, busy, add };
  const sample = (
    <button type="button" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-2 transition-colors hover:text-brand"
      onClick={() => source || assets.length || emphasis || opened ? review({ action: "sample" }) : void run({ action: "sample" })}>
      <Shapes className="size-4" />载入向量示例
    </button>
  );
  return (
    <div className="exam-studio mx-auto max-w-[60rem]">
      <StudioHeading />
      <fieldset disabled={busy} className="min-w-0">
        <div className="exam-composer relative" data-dragging={dragging}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            if (!busy) drag(true);
          }}
          onDragLeave={(e) => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) drag(false); }}
          onDrop={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            accept(e.dataTransfer.files);
          }}
          onPaste={(e) => {
            if (!e.clipboardData.files.length) return;
            e.preventDefault();
            accept(e.clipboardData.files);
          }}>
          {dragging && <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-brand bg-brand-tint/95 font-semibold text-brand">
            <UploadCloud className="size-8" />松开以预览文件
          </div>}
          <div className="mx-4 flex items-center justify-between border-b border-rule sm:mx-6">
            <div role="group" aria-label="使用方式" className="flex w-full items-center justify-between gap-1 text-sm sm:w-auto sm:gap-5 md:gap-8 md:text-base">
              {tools.map(({ mode: option, Icon, title }) => (
                <button key={option} className="exam-mode" aria-pressed={active === option}
                  onClick={() => { if (active !== option) { choose(option); clearMessages(); } }}>
                  <Icon className="hidden size-4 sm:block md:size-5" aria-hidden />{title}
                </button>
              ))}
            </div>
            <div className="hidden md:block">{sample}</div>
          </div>
          <div className="px-4 sm:px-6">
            <textarea ref={input} id="source" aria-label="核对学习材料" rows={5} maxLength={12000}
              className="mt-4 block h-28 min-h-28 w-full resize-y sm:h-auto scroll-mt-20 bg-transparent text-base leading-relaxed text-ink placeholder:text-ink-3 focus-visible:outline-none sm:mt-5"
              value={source} placeholder={prompts[active]}
              onChange={(e) => {
                setSource(e.target.value);
                if (!e.target.value && !assets.length) include([]);
                clearMessages();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  generate();
                }
              }} />
            {assets.length > 0 && (
              <select aria-label="打开档案附件" className="field mt-2 min-w-0 max-w-full"
                value={opened && "id" in opened.source ? opened.source.id : ""}
                onChange={(e) => preview(assets.find((a) => a.id === e.target.value))}>
                <option value="">打开档案附件（{assets.length}）</option>
                {assets.map((a, i) => <option key={a.id} value={a.id}>{i + 1} · {a.name}</option>)}
              </select>
            )}
            {mode === "ai" && preferences && (
              <div className="exam-arrive mt-2">
                <div className="flex items-center gap-2 rounded-lg bg-paper px-3">
                <input aria-label="填写命题要求" maxLength={240} value={emphasis}
                  onChange={(e) => setEmphasis(e.target.value)}
                  className="h-11 min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-3"
                  placeholder="例如，多考易混概念，减少机械计算" />
                <Button variant="ghost" size="icon" aria-label="移除命题要求" onClick={() => { setEmphasis(""); showPreferences(false); }}><X /></Button>
                </div>
                {!emphasis && (
                  <div className="flex flex-wrap gap-x-4 text-sm text-brand">
                    {suggestions.map(([label, text]) => (
                      <button key={label} className="min-h-11 hover:underline" onClick={() => setEmphasis(text)}>
                        + {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-x-3 pb-2 sm:gap-x-6 sm:pb-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium hover:text-brand focus-within:ring-2 focus-within:ring-brand">
                <Paperclip className="size-4" aria-hidden />打开本机材料
                <input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.txt,.md" onChange={(e) => {
                  if (e.target.files) accept(e.target.files);
                  e.target.value = "";
                }} />
              </label>
              <button className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:text-brand" onClick={openArchive} aria-haspopup="dialog">
                <FolderOpen className="size-4" />从档案选材{included.length > 0 && <span className="tabular text-brand">{included.length}</span>}
              </button>
              {mode === "ai" && (
                <button className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium hover:text-brand aria-expanded:text-brand"
                  aria-expanded={preferences} onClick={() => showPreferences(!preferences)}>
                  <SlidersHorizontal className="size-4" />命题要求{emphasis.trim() && !preferences ? " · 已填" : ""}
                </button>
              )}
              <div className={"ml-auto min-h-11 items-center gap-2 " + (source || opened || assets.length ? "flex" : "hidden sm:flex")}>
                {(source || assets.length > 0 || opened) && (
                  <Button size="icon" variant="ghost" aria-label="清空材料" onClick={() => review({ action: "clear" })}><Trash2 /></Button>
                )}
                <span className={"tabular text-xs " + (tooLong ? "text-danger" : "text-ink-3")}>{source.length} / 12000</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-[inherit] border-t border-rule bg-paper/55 px-4 py-3 sm:px-6 sm:py-4">
            {paper ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 sm:w-auto sm:gap-x-4">
                <div role="group" aria-label="难度" className="inline-flex rounded-xl border border-rule bg-surface p-0.5">
                  {(["基础", "提高"] as const).map((value) => (
                    <button key={value} aria-pressed={level === value} onClick={() => setLevel(value)}
                      className="min-h-11 rounded-[0.6rem] px-3 sm:px-4 text-sm font-medium text-ink-2 transition-colors hover:text-brand aria-pressed:bg-brand-tint aria-pressed:text-brand">
                      {value}
                    </button>
                  ))}
                </div>
                <span className="tabular text-xs text-ink-2 sm:text-sm">16 题 · 100 分 · 60 分钟</span>
              </div>
            ) : (
              <p className="text-sm text-ink-2">{mode === "explain" ? "梳理条件、推导步骤和检验方法" : "坐标范围 −8 到 8，生成后可拖动端点"}</p>
            )}
            <div className="flex w-full grow items-center justify-end gap-3 sm:w-auto">
              {result && <a href="#draft" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm text-brand">看草稿<ArrowDown className="size-4" /></a>}
              <Button className="group flex-1 rounded-xl disabled:opacity-70 sm:flex-none" size="lg"
                onClick={generate} disabled={!canGenerate} title="⌘ / Ctrl + Enter">
                {busy ? <><LoaderCircle className="motion-safe:animate-spin" />处理中…</> :
                  <>{title} <ArrowRight className="motion-safe:transition-transform group-hover:translate-x-0.5" /></>}
              </Button>
            </div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 px-1 text-xs text-ink-2 sm:text-sm">
          {active === "vector" ? (
            <div className="flex flex-wrap items-center gap-x-4">
              {model.model && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-4 accent-brand" checked={mode === "guided"}
                  onChange={(e) => choose(e.target.checked ? "guided" : "vector")} />AI 选考点
              </label>}
              <span>{mode === "guided" ? "确认后由模型提炼考点，本站组卷。" : "本地组卷，不调用模型。"}
                {mode === "vector" && focus.length > 0 && "加练 " + focus.slice(0, 3).join("、")}</span>
            </div>
          ) : !available ? (
            <p className="text-warning">文本模型尚未配置，可使用向量专项或坐标演示。</p>
          ) : (
            <span>PDF、图片、TXT、MD 仅在浏览器中预览。</span>
          )}
          <span className="md:hidden">{sample}</span>
          <Link className="inline-flex min-h-11 items-center gap-1 hover:text-brand" href="/welcome/vectors" target="_blank">讲座示例<ArrowUpRight className="size-4" /></Link>
        </div>
      </fieldset>
      {pending && pending !== "archive" && <GenerationStatus action={pending} />}
      {notice && <p role="status" className="mt-2 text-sm text-success">{notice}</p>}
      {tooLong && <p role="alert" className="mt-2 text-sm text-danger">材料超过 12000 字，请先精简。</p>}
      {!picker && error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {opened && (
        <div ref={reader} tabIndex={-1} className="mt-4 scroll-mt-2 outline-none">
          <MaterialReader key={opened.key} source={opened.source} close={() => { preview(); requestAnimationFrame(() => reveal(input.current)); }}
            busy={busy} onAppend={append} onImage={model.vision ? (image) => review({ action: "vision", image }) : undefined} />
          <button className="min-h-11 text-sm text-brand" onClick={() => reveal(input.current)}>返回出题区 ↑</button>
        </div>
      )}
      {picker && <ArchivePicker {...library} error={error} close={() => { setPicker(false); report(""); }} />}
      {request && <ReviewRequest request={request} model={model} text={source} emphasis={emphasis}
        replace={result?.kind === "paper"} close={() => review(undefined)} proceed={() => void run(request)} />}
      {result && (
        <div ref={output} tabIndex={-1} className="exam-arrive mt-6 scroll-mt-3 outline-none" id="draft" key={revision} inert={busy}>
          {result.kind === "paper" ? (
            <Draft initial={result.paper} reason={result.reason} model={model} />
          ) : result.kind === "explain" ? (
            <Teaching explanation={result.explanation} />
          ) : (
            <VectorLab initial={result.diagram} />
          )}
        </div>
      )}
      <Library {...library} open={openArchive} savedCount={savedCount}>{children}</Library>
    </div>
  );
}
