"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronRight, FileAudio, FileText, Presentation, Search, X } from "lucide-react";
import { SubjectSwatch } from "@/components/subject-mark";
import { FILE_KINDS, type MaterialCategory, type FileKind } from "@/lib/enums";
import { fileKindLabel, materialCategoryLabel } from "@/lib/labels";
import { filterMaterials } from "@/lib/material-search";

type Props = {
  items: {
    id: number; title: string; date: string; category: MaterialCategory; subjectId: number;
    files: { id: string; name: string; kind: FileKind }[];
  }[];
  subjects: { id: number; slug: string; name: string; hue: number }[];
  decks: { id: number; title: string }[];
};

const tab = "min-h-11 shrink-0 border-b-2 border-transparent px-3 text-ink-2 transition-colors hover:text-brand aria-pressed:border-brand aria-pressed:font-semibold aria-pressed:text-brand";

export function Library({ items, subjects, decks }: Props) {
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const subject = subjects.find(row => row.id === Number(params.get("subject")));
  const kind = FILE_KINDS.find(type => type === params.get("kind")) ?? "";
  const showDecks = decks.length > 0 && params.get("view") === "decks";
  const rows = filterMaterials(items, subjects, query, subject?.id ?? 0, kind);
  const results = decks.filter(row => row.title.toLowerCase().includes(query.trim().toLowerCase()));

  function change(patch: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (patch.q !== undefined) setQuery(patch.q);
    window.history.replaceState(null, "", "/materials" + (next.size ? "?" + next : ""));
  }

  return <div className="min-w-0">
    <div className="mb-3 flex flex-wrap items-center gap-2 sm:gap-4">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
        <input aria-label="搜索资料" className={query ? "field pr-10 pl-10" : "field pl-10"} value={query} maxLength={120} type="text" inputMode="search"
          placeholder={showDecks ? "搜索课件标题" : "资料名或文件名"} onChange={e => change({ q: e.target.value })} />
        {query && <button type="button" aria-label="清空搜索" onClick={() => change({ q: "" })}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-2"><X className="size-4" /></button>}
      </div>
      {!showDecks && <select aria-label="文件类型" className="field w-auto max-w-28 sm:max-w-none" value={kind} onChange={e => change({ kind: e.target.value })}>
        <option value="">全部类型</option>
        {FILE_KINDS.map(type => <option key={type} value={type}>{fileKindLabel(type)}</option>)}
      </select>}
    </div>
    <div className="flex min-w-0 gap-1 overflow-x-auto border-b border-rule-strong" role="group" aria-label="筛选资料">
      <button className={tab} aria-pressed={!showDecks && !subject} onClick={() => change({ subject: "", view: "" })}>全部资料</button>
      {decks.length > 0 && <button className={tab} aria-pressed={showDecks} onClick={() => change({ view: "decks" })}>讲解与自测</button>}
      {subjects.map(row => <button key={row.id} className={tab} aria-pressed={!showDecks && subject?.id === row.id}
        onClick={() => change({ subject: String(row.id), view: "" })}>{row.name}</button>)}
    </div>
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 py-1 text-sm text-ink-2">
      <p role="status" className="tabular">{showDecks ? `已发布 · ${results.length} 份课件` :
        `${subject?.name ?? "最近更新"} · ${rows.length} 册`}</p>
      {subject && !showDecks && <Link className="inline-flex min-h-11 items-center font-medium text-brand" href={`/subjects/${subject.slug}`}>
        {subject.name}课程纪要<ChevronRight className="size-4" />
      </Link>}
    </div>
    <ul className="divide-y divide-rule overflow-clip rounded-lg border border-rule bg-surface">
      {showDecks ? results.map(row => <li key={row.id}>
        <Link className="flex items-center gap-3 p-4 font-medium text-brand wrap-anywhere hover:bg-brand-tint" href={`/materials/courseware/${row.id}`}>
          <Presentation className="size-5 shrink-0" />{row.title}<ChevronRight className="ml-auto size-4 shrink-0" />
        </Link>
      </li>) : rows.map(({ item, matched, preview }) => {
        const course = subjects.find(row => row.id === item.subjectId);
        const Icon = preview?.kind === "audio" ? FileAudio : FileText;
        return <li key={item.id}>
          <Link className="group flex min-w-0 items-center gap-3 px-3 py-4 transition-colors hover:bg-brand-tint/50 sm:gap-5 sm:px-5"
            href={`/materials/${item.id}` + (matched ? "#file-" + matched.id : "")}>
            <span className="flex size-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-md bg-brand-tint text-xs font-semibold text-brand">
              {preview?.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img loading="lazy" alt="" className="size-full object-cover" src={`/api/files/${preview.id}?v=thumb`} />
              ) : <><Icon className="size-5" />{preview ? fileKindLabel(preview.kind) : "资料"}</>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold wrap-anywhere group-hover:text-brand">{item.title}</span>
              {matched && <span className="block truncate text-sm text-brand">{matched.name}</span>}
              <span className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-2">
                {course && <><SubjectSwatch hue={course.hue} />{course.name}</>}
                {item.category !== "other" && <span>· {materialCategoryLabel(item.category)}</span>}
                <span>· {item.files.length} 份</span>
                <span className="tabular ml-auto">{item.date}</span>
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
          </Link>
        </li>;
      })}
    </ul>
    {!(showDecks ? results : rows).length && <div className="py-8 text-center">
      {!items.length && !showDecks ? <p>还没有资料，上传后会出现在这里。</p> :
        <><p>没有符合条件的{showDecks ? "课件" : "资料"}。</p>
          <button className="min-h-11 font-medium text-brand" onClick={() => change({ q: "", kind: "", subject: "" })}>清除筛选</button></>}
    </div>}
  </div>;
}
