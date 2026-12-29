"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, Check, ChevronRight, FileText, Folder, MessageSquareText, Plus, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { CatalogItem } from "@/lib/services/exam";

type SourceList = {
  catalog: CatalogItem[];
  included: string[];
  busy: boolean;
  add: (keys: string[]) => void;
};
const limit = 12;
const kinds = ["课次", "资料", "作业", "反馈"];

export function ArchivePicker({ catalog, included, busy, add, close, error }: SourceList & {
  close: () => void;
  error: string;
}) {
  const [subject, setSubject] = useState("");
  const [kind, setKind] = useState("");
  const [query, search] = useState("");
  const [selection, select] = useState<string[]>([]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((s) =>
      (!subject || s.subject === subject) && (!kind || s.kind === kind) &&
      [s.date, s.label, s.kind, s.subject].join(" ").toLowerCase().includes(q),
    );
  }, [catalog, kind, subject, query]);
  const remaining = limit - included.length;
  const recent = shown.filter((s) => !included.includes(s.key)).slice(0, remaining);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
      <DialogContent className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 sm:max-w-2xl sm:p-6"
        showCloseButton={!busy}>
        <div>
          <DialogTitle className="pr-10 text-lg font-semibold">从档案选材</DialogTitle>
          <DialogDescription className="mt-1">
            追加到已有文字后面，最多选 {limit} 份。附件可另选页摘录。
          </DialogDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-0 grow basis-full sm:basis-52">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
            <input className="field pl-9" aria-label="搜索档案材料" placeholder="日期、章节或关键词"
              type="search" value={query} onChange={(e) => search(e.target.value)} />
          </label>
          <select aria-label="筛选科目" className="field min-w-0 flex-1 sm:max-w-32"
            value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">全部科目</option>
            {Array.from(new Set(catalog.map((c) => c.subject))).map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="筛选类型" className="field min-w-0 flex-1 sm:max-w-32"
            value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">全部类型</option>
            {kinds.map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>
        <div className="min-h-0 max-h-[48dvh] divide-y divide-rule overflow-y-auto overscroll-contain border-y border-rule">
          {shown.map((item) => {
            const used = included.includes(item.key);
            const selected = selection.includes(item.key);
            return (
              <label key={item.key} className="flex min-h-11 cursor-pointer items-center gap-3 px-2 py-3 hover:bg-paper has-checked:bg-brand-tint has-disabled:cursor-default">
                <input type="checkbox" className="size-4 shrink-0 accent-brand"
                  checked={selected || used} disabled={used || busy || (selection.length >= remaining && !selected)}
                  onChange={() => select(selected ? selection.filter((k) => k !== item.key) : [...selection, item.key])} />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className="tabular block text-xs text-ink-2">{item.date}　{item.subject} · {item.kind}</span>
                  <span className="text-base">{item.label}</span>
                </span>
                {used && <span className="text-xs text-brand">已加入</span>}
              </label>
            );
          })}
          {!shown.length && (
            <p className="py-8 text-center text-ink-2">{catalog.length ? "没有匹配的材料，请调整筛选条件。" : "还没有教学记录。可以先补录，或直接打开本机材料。"}</p>
          )}
        </div>
        <div>
          {error && <p role="alert" className="mb-2 text-danger">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-brand">
              {selection.length > 0 ? (
                <button className="min-h-11" disabled={busy} onClick={() => select([])}>清除勾选</button>
              ) : subject && recent.length > 0 ? (
                <button className="min-h-11" disabled={busy} onClick={() => select(recent.map((s) => s.key))}>选本科最近 {recent.length} 份</button>
              ) : (
                <Link href="/admin/history" target="_blank" className="inline-flex min-h-11 items-center gap-1">
                  批量补录 <ArrowUpRight className="size-4" />
                </Link>
              )}
            </div>
            <Button size="sm" disabled={!selection.length || busy} onClick={() => add(selection)}>
              {busy ? "正在读取…" : "加入所选 " + selection.length + " 份"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

export function Library({ catalog, included, busy, add, open, savedCount, children }: SourceList & {
  open: () => void;
  savedCount: number;
  children: ReactNode;
}) {
  // 保留「全部试卷」和学情中心的 #saved 深链接。
  const saved = useSyncExternalStore(subscribe, () => location.hash === "#saved", () => false);
  return (
    <section id="saved" className="mt-6 scroll-mt-4 sm:mt-9" aria-label="材料和试卷">
      <div id="recent" className="flex items-center justify-between gap-1 border-b border-rule-strong">
        <div className="flex items-center gap-5 sm:gap-7">
          <a href="#recent" className={"exam-mode text-sm sm:text-base " + (!saved ? "font-semibold" : "")}
            aria-current={saved ? undefined : "location"}>最近材料</a>
          <a href="#saved" className="exam-mode text-sm sm:text-base"
            aria-current={saved ? "location" : undefined}>
            已保存的专项卷 <span className="tabular text-xs">{savedCount}</span>
          </a>
        </div>
        {!saved && (
          <button onClick={open} className="inline-flex min-h-11 items-center gap-1 text-sm text-ink-2 hover:text-brand">
            全部<span className="hidden sm:inline">材料</span><ChevronRight className="size-4" />
          </button>
        )}
      </div>
      <div key={String(saved)} className="exam-arrive">
        {saved ? children : (
          <>
            <ul className="divide-y divide-rule">
              {catalog.slice(0, 4).map((item) => {
                const used = included.includes(item.key);
                const Icon = item.kind === "资料" ? Folder : item.kind === "反馈" ? MessageSquareText
                  : item.kind === "课次" ? BookOpen : FileText;
                return (
                  <li key={item.key}>
                    <button type="button" disabled={used || busy || included.length >= limit} onClick={() => add([item.key])}
                      className="group flex min-h-16 w-full items-center gap-3 py-3 text-left transition-colors enabled:hover:text-brand sm:gap-4">
                      <Icon className="size-5 shrink-0 text-ink-3 group-hover:text-brand" aria-hidden />
                      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                        <span className="block w-28 shrink-0 truncate text-xs text-ink-2 sm:text-sm">{item.subject} · {item.kind}</span>
                        <span className="block truncate text-sm font-medium sm:text-base">{item.label}</span>
                      </span>
                      <span className="tabular hidden text-sm text-ink-3 sm:block">{item.date}</span>
                      <span className="inline-flex items-center gap-1 text-sm text-brand">
                        {used ? <Check className="size-4" /> : <Plus className="size-4 motion-safe:transition-transform group-hover:scale-110" />}
                        <span className={used ? "" : "sr-only sm:not-sr-only"}>{used ? "已加入" : "加入"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!catalog.length && <p className="py-6 text-sm text-ink-2">还没有课程记录。可以从本机打开笔记，也可以粘贴一段课堂反馈。</p>}
          </>
        )}
      </div>
    </section>
  );
}
