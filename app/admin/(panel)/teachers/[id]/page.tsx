import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth";
import { getTeacherRecord, listSubjects } from "@/lib/queries";
import { teacherStatus, type TeacherDraft } from "@/lib/teacher-directory";
import { TeacherEditor } from "./teacher-editor";

export const metadata: Metadata = { title: "编辑老师简历" };

export default async function TeacherPage({ params, searchParams }: PageProps<"/admin/teachers/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { source } = await searchParams;
  const row = id === "new" ? undefined : getTeacherRecord(id);
  if (!row && id !== "new") notFound();
  const subjects = listSubjects();
  const existing = subjects.filter(subject => subject.teacherProfile.trim());
  const original = !row && typeof source === "string" ? existing.find(s => String(s.id) === source) : null;
  const valid = new Set(subjects.map(s => s.id));
  const draft: TeacherDraft = row?.draft ?? {
    name: original?.teacherName ?? "", subjects: original ? [original.id] : [], kind: "tutor", raw: original?.teacherProfile ?? "",
  };
  const deleted = draft.subjects.some(subjectId => !valid.has(subjectId));
  return <>
    <PageHeader
      title={row ? "编辑老师简历" : "新增老师简历"}
      back={{ href: "/admin/teachers", label: "老师简历库" }}
      description={row
        ? teacherStatus(row) + (row.changed ? " · 档案仍展示上一次发布的版本。" : "")
        : "先保存到教务，再核对展示内容。简历库不会改动原有的科目介绍。"}
    />
    {!row && existing.length > 0 && <details className="mb-5 rounded-lg border border-rule bg-surface px-4">
      <summary className="min-h-11 cursor-pointer py-2.5 font-medium">从科目介绍复制</summary>
      <p className="mb-1 text-sm text-ink-2">选择科目后重新打开一份草稿，当前未保存的内容会丢失。原科目页仍将单独展示已有介绍。</p>
      <div className="mb-2 flex flex-wrap gap-2">
        {existing.map(item => <Link key={item.id} href={"/admin/teachers/new?source=" + item.id}
          className="inline-flex min-h-11 items-center px-2 text-brand hover:underline">{item.name} {item.teacherName}</Link>)}
      </div>
    </details>}
    {deleted && <p role="alert" className="mb-4 text-warning">有科目已删除，请重新核对关联科目并保存。</p>}
    <TeacherEditor
      key={row ? row.id + "-" + row.revision : "new-" + (original?.id ?? "")}
      id={row?.id ?? randomUUID()} revision={row?.revision ?? 0}
      initial={{ ...draft, subjects: draft.subjects.filter(subjectId => valid.has(subjectId)) }}
      hasPublished={!!row?.published} needsSave={deleted || !row} changed={row?.changed ?? false}
      subjects={subjects.map(({ id, name, hue }) => ({ id, name, hue }))}
    />
  </>;
}
