"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowRight, BookOpenCheck, FileText, Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MaterialReader } from "@/components/exams/material-reader";
import { MathText } from "@/components/exams/math";
import { VectorLab } from "@/components/exams/vector-lab";
import { readExamMaterials, requestExamDraft } from "@/app/admin/exam-actions";
import {
  sampleNotes,
  parseCoordinates,
  vectorFocus,
  type Explanation,
  type Exam,
  type ExamRequest,
  type Diagram,
} from "@/lib/exam";
import { buildVectorExam } from "@/lib/exam-build";
import type { CatalogItem, SourceAsset } from "@/lib/services/exam";
import { Draft } from "./draft";

type Props = {
  model: { model: string; vision: string; host: string };
  catalog: CatalogItem[];
  chosen: string[];
  practice?: "vector" | "ai";
  initial?: { text: string; assets: SourceAsset[]; focus?: string[] };
};
type Result =
  | { kind: "explain"; explanation: Explanation }
  | { kind: "paper"; paper: Exam; reason: string }
  | { kind: "diagram"; diagram: Diagram };
const options = {
  guided: "AI 选考点 · 向量专项",
  ai: "AI 自主命题 · 各科",
  explain: "AI 分步解题",
  vector: "向量专项 · 本地组卷",
  diagram: "坐标演示 · 本地计算",
};
type Mode = keyof typeof options;
const help: Record<Mode, string> = {
  guided: "模型从反馈中选取优先考点，本站用坐标法题型生成一套平面向量卷。",
  vector: "针对平面向量，用材料里的重点调整变式。无需模型，坐标题由程序计算。",
  ai: "按材料中实际学过的内容实时出题，适合其他专题。模型答案需复核。",
  explain: "输入一道题，生成条件、推导与检验。适合的坐标题会附互动图。",
  diagram: "输入两个点，如 A(-2,1)，B(4,-3)。各坐标为 −8 至 8 的整数。",
};
function Teaching({ explanation: x }: { explanation: Explanation }) {
  return (
    <section className="space-y-4">
      <p className="text-sm text-brand">AI 解题草稿　/　请核对推导</p>
      <h2 className="text-xl font-semibold">{x.title}</h2>
      <p>
        <MathText text={x.problem} />
      </p>
      {x.diagram && <VectorLab initial={x.diagram} />}
      <ol className="divide-y divide-rule rounded-lg border border-rule bg-surface px-5">
        {x.steps.map((step, i) => (
          <li key={i} className="flex gap-4 py-5">
            <span className="tabular font-semibold text-brand">0{i + 1}</span>
            <div className="min-w-0 overflow-x-auto">
              <p className="mb-2 font-semibold">{step.label}</p>
              <MathText text={step.body} />
            </div>
          </li>
        ))}
      </ol>
      <p className="overflow-x-auto rounded-lg bg-brand-tint p-4 text-brand">
        <MathText text={x.result} />
      </p>
    </section>
  );
}
export function ExamStudio({ catalog, model, initial, chosen, practice }: Props) {
  const [selected, pick] = useState(chosen);
  const [subject, filter] = useState("");
  const [query, search] = useState("");
  const [source, setSource] = useState(initial?.text ?? "");
  const [assets, setAssets] = useState(initial?.assets ?? []);
  const [mode, choose] = useState<Mode>(practice ?? "vector");
  const [level, setLevel] = useState<Exam["level"]>("提高");
  const [result, setResult] = useState<Result>();
  const [revision, bump] = useState(0);
  const [pending, start] = useTransition();
  const [error, report] = useState("");
  const [notice, tell] = useState(practice ? "已带入失分题和训练重点，未带入分数、答案或教务备注。" : "");
  const output = useRef<HTMLDivElement>(null);
  const shown = useMemo(
    () =>
      catalog.filter(
        (s) =>
          (!subject || s.subject === subject) && (s.label + s.kind + s.date + s.subject).includes(query.trim()),
      ),
    [catalog, query, subject],
  );
  const needsAI = mode !== "vector" && mode !== "diagram";
  const ready = !needsAI || !!model.model;
  const focus = initial?.text === source && initial.focus ? initial.focus : vectorFocus(source);
  function append(text: string) {
    const next = [source, text].filter(Boolean).join("\n\n");
    if (next.length > 12000) {
      report("合并后超过 12000 字，请先精简材料。");
      return;
    }
    report("");
    setSource(next);
    tell("已追加到材料末尾。请对照原文核对公式和姓名。");
  }
  function load(keys: string[]) {
    if (!keys.length) return;
    if (source.trim() && !window.confirm("用所选记录替换编辑框和附件列表？已生成的草稿会保留。")) return;
    report("");
    tell("");
    start(async () => {
      try {
        const { result: r, error: e } = await readExamMaterials(keys);
        if (!r) {
          report(e ?? "未找到材料");
          return;
        }
        pick(keys);
        setSource(r.text);
        setAssets(r.assets);
        tell("已带入 " + keys.length + " 份记录，附件请按页选取。");
      } catch {
        report("读取失败，请刷新后重试。");
      }
    });
  }
  function display(value: Result) {
    setResult(value);
    bump((n) => n + 1);
    requestAnimationFrame(() => output.current?.scrollIntoView({ block: "start" }));
  }
  function ask(action: ExamRequest["mode"], image?: string) {
    const vision = action === "vision";
    if (
      !window.confirm(
        "请确认已移除个人信息并获授权。将向 " +
          model.host +
          " 的 " +
          (vision ? model.vision : model.model) +
          " 发送" +
          (vision ? "当前预览的单页图片" : "材料框中的文字，不含附件") +
          "，可能消耗模型额度。继续吗？",
      )
    )
      return;
    report("");
    tell("");
    start(async () => {
      try {
        const { draft, error: e } = await requestExamDraft({
          source: vision ? "仅摘录当前教学资料页。" : source,
          mode: action,
          level,
          confirm: true,
          image,
        });
        if (!draft) {
          report(e ?? "生成失败，请再试。");
          return;
        }
        if (draft.kind === "notes") append(draft.notes);
        else display(draft);
      } catch {
        report("连接中断，材料和上一版草稿已保留。");
      }
    });
  }
  function generate() {
    report("");
    tell("");
    if (result?.kind === "paper" && !window.confirm("替换尚未保存的试卷草稿？如有修改，请先保存。")) return;
    if (mode === "diagram") {
      const diagram = parseCoordinates(source);
      if (!diagram) {
        report("请只输入两个整数坐标点，各分量须在 −8 到 8 之间。");
        return;
      }
      return display({ kind: "diagram", diagram });
    }
    if (mode === "vector" || mode === "guided") {
      if (!/向量|基底|共线|模长|定比分点|平行四边形/.test(source)) {
        report("向量专项需要平面向量的学习材料。其他专题请选择 AI 自主命题。");
        return;
      }
      if (mode === "vector") {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        try {
          display({
            kind: "paper",
            paper: buildVectorExam(seed, level, focus),
            reason:
              "本地组合 · " +
              (focus.length ? "加练 " + focus.slice(0, 3).join("、") : "覆盖基础考点") +
              "。已按 8 道单选、4 道填空、4 道解答排版。",
          });
        } catch {
          report("参数未通过校验，请换一组重试。");
        }
        return;
      }
    }
    ask(mode);
  }

  return (
    <>
      <fieldset
        disabled={pending}
        className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
      >
        <div className="min-w-0 rounded-xl border border-rule bg-surface p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <FileText className="size-5 text-brand" />
            从档案选材
          </h2>
          <p className="mt-1 text-sm text-ink-2">已上课程、资料册与最近的群作业和反馈。一次最多 12 份。</p>
          {catalog.length > 0 ? (
            <>
              <div className="mt-4 flex gap-2">
                <select
                  className="field max-w-28"
                  aria-label="筛选科目"
                  value={subject}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">全部科目</option>
                  {Array.from(new Set(catalog.map((c) => c.subject))).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <input
                  className="field min-w-0 flex-1"
                  aria-label="搜索档案材料"
                  placeholder="日期、章节或关键词"
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <div className="my-3 max-h-80 divide-y divide-rule overflow-y-auto border-y border-rule">
                {shown.map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-11 cursor-pointer items-start gap-3 px-1 py-3 hover:bg-paper has-checked:bg-brand-tint"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-brand"
                      checked={selected.includes(item.key)}
                      disabled={selected.length >= 12 && !selected.includes(item.key)}
                      onChange={() =>
                        pick(
                          selected.includes(item.key)
                            ? selected.filter((k) => k !== item.key)
                            : [...selected, item.key],
                        )
                      }
                    />
                    <span className="min-w-0 wrap-anywhere">
                      <span className="tabular block text-sm text-ink-2">
                        {item.date}　{item.subject} · {item.kind}
                      </span>
                      {item.label}
                    </span>
                  </label>
                ))}
                {!shown.length && <p className="p-3 text-ink-2">没有符合条件的记录。</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={!selected.length} onClick={() => load(selected)}>
                  带入所选 {selected.length} 份
                </Button>
                <Button
                  variant="ghost"
                  disabled={!shown.length || !subject}
                  onClick={() => load(shown.slice(0, 12).map((s) => s.key))}
                >
                  取本科最近记录
                </Button>
                {selected.length > 0 && (
                  <Button variant="ghost" onClick={() => pick([])}>
                    清除勾选
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="mt-4 rounded-md bg-paper p-3 text-ink-2">
              暂无记录。可以直接粘贴反馈、打开笔记，或试用右侧示例。
            </p>
          )}
          <div className="mt-5 border-t border-rule pt-4">
            <MaterialReader
              assets={assets}
              busy={pending}
              onAppend={append}
              onImage={model.vision ? (img) => ask("vision", img) : undefined}
            />
          </div>
        </div>
        <div className="min-w-0 space-y-4 rounded-xl border border-rule bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="source" className="flex items-center gap-2 text-lg font-semibold">
              <BookOpenCheck className="size-5 text-brand" />
              核对学习材料
            </label>
            <button
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand"
              onClick={() => {
                if (source.trim() && !window.confirm("替换材料框内容为匿名示例？")) return;
                setSource(sampleNotes);
                choose("vector");
                report("");
                tell("已载入两次示例课的要点，不会写回档案。");
              }}
            >
              <Shapes className="size-4" />
              载入向量示例
            </button>
          </div>
          <textarea
            id="source"
            rows={9}
            maxLength={12000}
            className="field resize-y"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              tell("");
              report("");
            }}
            placeholder="粘贴老师反馈、笔记摘录或一道题。写清本次考查范围，把下节课预习内容单独标出。"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-ink-2">
            <span>请移除姓名、学校和联系方式。原始附件不会随文字发送。</span>
            <span className="tabular">{source.length} / 12000</span>
          </div>
          {notice && (
            <p role="status" className="text-sm text-success">
              {notice}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <label className="min-w-0 flex-auto font-medium">
              使用方式
              <select
                className="field mt-1"
                value={mode}
                onChange={(e) => {
                  choose(e.target.value as Mode);
                  report("");
                }}
              >
                {(["vector", "guided", "ai", "explain", "diagram"] as const).map((m) => (
                  <option value={m} key={m}>
                    {options[m]}
                  </option>
                ))}
              </select>
            </label>
            {!["diagram", "explain"].includes(mode) && (
              <label className="font-medium">
                难度
                <select
                  className="field mt-1"
                  value={level}
                  onChange={(e) => setLevel(e.target.value === "基础" ? "基础" : "提高")}
                >
                  <option>基础</option>
                  <option>提高</option>
                </select>
              </label>
            )}
          </div>
          <p className="text-sm text-ink-2">{help[mode]}</p>
          {needsAI && (
            <p className={"text-sm " + (ready ? "text-ink-2" : "text-warning")}>
              {ready ? model.host + " · " + model.model : "当前未配置文本模型。可先用本地组卷或坐标演示。"}
            </p>
          )}
          {mode === "vector" && focus.length > 0 && (
            <p className="text-sm font-medium text-brand">识别到　{focus.join(" · ")}</p>
          )}
          {error && (
            <p className="text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={generate} disabled={pending || !ready || !source.trim() || source.length > 12000}>
              {pending
                ? "处理中…"
                : mode === "diagram"
                  ? "画出坐标图"
                  : mode === "explain"
                    ? "拆解这道题"
                    : result?.kind === "paper"
                      ? "重新组卷"
                      : "生成专项卷"}
              <ArrowRight />
            </Button>
            {result && (
              <a href="#draft" className="inline-flex min-h-11 items-center gap-1 text-sm text-brand">
                看草稿 <ArrowDown className="size-4" />
              </a>
            )}
          </div>
        </div>
      </fieldset>
      <div ref={output} className="mt-8 scroll-mt-24" id="draft">
        {result?.kind === "paper" ? (
          <Draft key={revision} initial={result.paper} reason={result.reason} />
        ) : result?.kind === "explain" ? (
          <Teaching key={revision} explanation={result.explanation} />
        ) : result?.kind === "diagram" ? (
          <VectorLab key={revision} initial={result.diagram} />
        ) : null}
      </div>
    </>
  );
}
