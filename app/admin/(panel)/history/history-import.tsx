"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Plus, RotateCw } from "lucide-react";
import { saveHistory } from "@/app/admin/history-actions";
import { SubjectPicker } from "@/components/admin/choice";
import { Field } from "@/components/admin/field";
import { ImportHeader } from "@/components/admin/import-header";
import { Button } from "@/components/ui/button";
import {
  belongsToStudent, type HistoryRow, MAX_FEEDBACK, MAX_HISTORY, MAX_TOPIC, splitHistory,
} from "@/lib/history";
import { summarizeUploads } from "@/lib/upload-queue";
import { AttachmentList, type Attachment, uploadHistoryFiles } from "./history-files";

type Subject = { id: number; name: string; hue: number };
type Draft = { key: number; row: HistoryRow; files: Attachment[] };
type Saved = { id: number; title: string; created: boolean; files: Attachment[] };

const example = `上课日期：2025年12月25日
授课主题：平面向量
课堂表现：能用已知向量表示未知向量。
课后作业：整理笔记，复习向量基底。

上课日期：2025年12月28日
授课主题：平面向量的坐标运算
课堂表现：能够独立完成向量加减、数乘和模长计算。
课后作业：整理错题，练习平行四边形求点。`;

export function HistoryImport({ owner, subjects, today }: { owner: string; subjects: Subject[]; today: string }) {
  const [subjectId, setSubjectId] = useState<number>();
  const [source, setSource] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const start = useRef<HTMLDivElement>(null);
  const serial = useRef(0);
  const subject = subjects.find(s => s.id === subjectId);
  const reviewing = drafts.length > 0;
  const archived = saved.length > 0;
  const mismatch = drafts.some(d => !belongsToStudent(owner, d.row.reported));
  const fileCount = drafts.reduce((total, d) => total + d.files.length, 0);
  const invalid = drafts.some(d => d.files.some(file => file.status === "invalid"));

  useEffect(() => {
    if (archived || reviewing) start.current?.focus();
  }, [archived, reviewing]);
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  function preview() {
    const rows = splitHistory(source, owner);
    if (!rows.length) return setError("请粘贴课堂反馈。");
    if (rows.length > MAX_HISTORY) return setError("一次最多整理 50 节，请分批粘贴。");
    setDrafts(rows.map(row => ({ row, files: [], key: ++serial.current })));
    setError("");
  }

  function update(index: number, part: Partial<Draft>) {
    setDrafts(current => current.map((d, i) => i === index ? { ...d, ...part } : d));
    setError("");
  }

  async function upload(sets: Saved[]) {
    await uploadHistoryFiles(sets, (row, index, item) => {
      setSaved(prev => prev.map((s, i) => i === row
        ? { ...s, files: s.files.map((file, j) => j === index ? item : file) } : s));
    });
  }

  async function submit() {
    if (pending || !subject || invalid || mismatch || !drafts.length) return;
    setPending(true);
    setError("");
    try {
      const result = await saveHistory({ owner, subjectId, confirm: true, rows: drafts.map(d => d.row) });
      if (!result.ok) return setError(result.error);
      const sets = result.sets.map((set, i) => ({ ...set, files: drafts[i].files }));
      setSaved(sets);
      setDrafts([]);
      setSource("");
      await upload(sets);
    } catch {
      setError("没有收到完整结果。请检查网络和登录状态，重复提交会跳过已存的相同反馈。");
    } finally {
      setPending(false);
    }
  }

  if (archived) {
    const summary = summarizeUploads(saved.flatMap(s => s.files.map(f => f.status)));
    const ids = [...new Set([...saved].sort((a, b) => b.title.localeCompare(a.title)).map(s => s.id))];
    const created = saved.filter(s => s.created).length;
    return (
      <div ref={start} tabIndex={-1} className="max-w-3xl scroll-mt-20 space-y-5 outline-none">
        <ImportHeader mode="batch" busy={pending} dirty={!!summary.retryable} />
        <div role="status" className="space-y-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CheckCircle2 className="size-5 text-success" aria-hidden />{subject?.name}反馈已归档
          </h2>
          <p>新建 {created} 本笔记，跳过 {saved.length - created} 条重复反馈。</p>
          {pending ? <p>文件上传中，请保持页面打开。</p> :
            <p className="text-ink-2">已上传 {summary.done} 个文件，跳过 {summary.duplicate} 个重复文件。</p>}
          {!!summary.failed && <p className="text-warning">{summary.failed} 个文件未上传。可从对应笔记追加文件。</p>}
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
        {!pending && (
          <div className="flex flex-wrap gap-3">
            {!!summary.retryable && (
              <Button variant="outline" onClick={async () => {
                setPending(true);
                try { await upload(saved); } finally { setPending(false); }
              }}><RotateCw />重试失败的 {summary.retryable} 个文件</Button>
            )}
            <Button asChild>
              <Link href={"/admin/exams?sets=" + ids.slice(0, 12).join(",")}>
                {ids.length > 12 ? "用最近 12 本笔记组卷" : "用本批笔记组卷"}<ArrowRight />
              </Link>
            </Button>
            <Button variant="outline" onClick={() => { setSaved([]); setError(""); }}>继续补录</Button>
          </div>
        )}
        <ul className="divide-y divide-rule rounded-lg border border-rule bg-surface px-4">
          {saved.map(({ id, title, files, created }, i) => (
            <li key={i} className="py-3">
              <div className="flex items-center justify-between gap-3">
                {pending ? <span className="wrap-anywhere">{title}</span> :
                  <Link href={`/admin/materials/${id}`} className="inline-flex min-h-11 items-center wrap-anywhere font-medium text-brand">{title}</Link>}
                <span className="shrink-0 text-sm text-ink-3">{created ? "新建" : "已存在"}</span>
              </div>
              <AttachmentList files={files} id={"saved-" + i} />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div ref={start} tabIndex={-1} className="scroll-mt-20 outline-none">
      <ImportHeader mode="batch" busy={pending} dirty={!!source.trim() || reviewing} />
      <fieldset className="min-w-0 max-w-4xl space-y-6" disabled={pending}>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-tint px-4 py-3">
          <span className="font-semibold text-brand wrap-anywhere">当前档案 · {owner}</span>
          <span className="text-sm text-ink-2">同一名学生，同一科目，每批最多 50 节</span>
        </div>
        <SubjectPicker subjects={subjects} value={subjectId} onChange={id => { setSubjectId(id); setError(""); }} />
        {!reviewing ? (
          <>
            <Field label="多节课的反馈" htmlFor="history-source"
              hint="每节以完整上课日期开头，也可以用单独一行的 --- 分隔。只在本页整理，确认后才会写入。">
              <textarea id="history-source" className="field" rows={11}
                placeholder={example} value={source} onChange={e => { setSource(e.target.value); setError(""); }} />
            </Field>
            {error && <p className="text-danger" role="alert">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button disabled={!subject || !source.trim()} onClick={preview}>预览并配资料<ArrowRight /></Button>
              {!source && <Button variant="ghost" onClick={() => setSource(example)}>填入两节课的示例</Button>}
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="text-lg font-semibold">核对 {drafts.length} 节{subject?.name}课</h2>
              <p className="mt-1 text-ink-2">先核实学生、日期和学习进度，再为每节多选笔记照片、PDF 等资料。请检查称呼和附件中的个人信息。</p>
              <details className="mt-2">
                <summary className="min-h-11 cursor-pointer py-2 text-brand">对照粘贴原文</summary>
                <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-paper p-4 wrap-anywhere">{source}</p>
              </details>
            </div>
            <ol className="divide-y divide-rule rounded-lg border border-rule bg-surface">
              {drafts.map(({ key, row, files }, i) => {
                const edit = (changes: Partial<HistoryRow>) => update(i, { row: { ...row, ...changes } });
                return (
                  <li key={key} className="min-w-0 space-y-4 px-4 pt-3 pb-6 sm:px-6">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">第 {i + 1} 节</h3>
                      <Button variant="ghost" size="sm" aria-label={`移除第 ${i + 1} 节`} onClick={() => {
                        setDrafts(drafts.filter(d => d.key !== key));
                        setError("");
                      }}>移除此节</Button>
                    </div>
                    {!belongsToStudent(owner, row.reported) && (
                      <p className="rounded-lg bg-warning-tint p-3 text-warning" role="alert">
                        这节反馈的姓名与当前档案不符，已阻止归档。请移除此节或返回检查原文。
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                      <Field label="上课日期" htmlFor={"date-" + key}>
                        <input type="date" id={"date-" + key} max={today} value={row.date} className="field min-w-0"
                          onChange={e => edit({ date: e.target.value })} />
                      </Field>
                      <Field label="授课主题" htmlFor={"topic-" + key}
                        error={row.topic.length > MAX_TOPIC ? "主题过长，请精简至 67 字内" : undefined}>
                        <input id={"topic-" + key} value={row.topic} className="field"
                          onChange={e => edit({ topic: e.target.value })} />
                      </Field>
                    </div>
                    <Field label="学习进度与作业" htmlFor={"feedback-" + key}
                      error={row.note.length > MAX_FEEDBACK ? "反馈超过 1000 字，请精简或拆分" : undefined}>
                      <textarea id={"feedback-" + key} rows={5} value={row.note} className="field"
                        onChange={e => edit({ note: e.target.value })} />
                    </Field>
                    <AttachmentList id={"file-" + key} files={files} change={files => update(i, { files })} />
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={drafts.length >= MAX_HISTORY} onClick={() =>
                setDrafts([...drafts, { key: ++serial.current, row: { date: "", topic: "", note: "", reported: "" }, files: [] }])
              }><Plus />补一节</Button>
              <Button variant="ghost" onClick={() => { setDrafts([]); setError(""); }}>放弃校对，返回原文</Button>
            </div>
            <div className="space-y-3 border-t border-rule pt-5">
              <p className="text-ink-2 wrap-anywhere">将写入 {owner} 的{subject?.name}资料，共 {drafts.length} 节、{fileCount} 个文件。同日同主题的相同反馈会自动跳过。</p>
              {invalid && <p role="alert" className="text-danger">请先移除无效文件。</p>}
              {mismatch && <p role="alert" className="text-danger">有姓名不匹配的反馈，请先核对。</p>}
              {error && <p role="alert" className="text-danger">{error}</p>}
              <Button disabled={!subject || mismatch || invalid} onClick={submit}>
                {pending ? "归档中…" : "确认归档并上传"}
              </Button>
            </div>
          </>
        )}
      </fieldset>
    </div>
  );
}
