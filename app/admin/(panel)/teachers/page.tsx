import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { TeacherFilter, TeacherHeading } from "@/components/teacher-directory";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { listSubjects, listTeacherRecords } from "@/lib/queries";
import { teacherFilter, teacherStatus } from "@/lib/teacher-directory";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "老师简历库" };

export default async function TeachersAdmin({ searchParams }: PageProps<"/admin/teachers">) {
  await requireAdmin();
  const kind = teacherFilter((await searchParams).kind);
  const subjects = listSubjects();
  const teachers = listTeacherRecords();
  const shown = teachers.filter(row => !kind || row.draft.kind === kind);
  const published = teachers.filter(row => row.published).length;
  return <>
    <PageHeader title="老师简历库"
      description="可关联多门科目。保存的草稿仅教务可见，发布后家长和老师可在档案中查看。"
      back={{ href: "/admin/subjects", label: "科目与老师" }}
      actions={<>
        <Button asChild variant="outline"><Link href="/teachers">查看已发布简历</Link></Button>
        <Button asChild><Link href="/admin/teachers/new"><Plus />新增简历</Link></Button>
      </>} />
    <TeacherFilter base="/admin/teachers" selected={kind} />
    <div className="reading-enter" key={kind ?? "all"}>
      <p className="tabular mb-3 text-sm text-ink-2">当前 {shown.length} 份 · 全库已发布 {published} 份</p>
      {shown.length ? <ul className="divide-y divide-rule rounded-lg border border-rule bg-surface">
        {shown.map(row => <li key={row.id}>
          <Link className="flex min-h-11 items-center gap-3 px-4 py-4 transition-colors duration-150 hover:bg-brand-tint/40 sm:px-6"
            href={"/admin/teachers/" + row.id}>
            <div className="min-w-0 flex-1">
              <TeacherHeading name={row.draft.name} kind={row.draft.kind} subjects={subjects.filter(s => row.draft.subjects.includes(s.id))} />
              <p className="tabular mt-1 text-sm text-ink-3">{formatDateTime(new Date(row.updated))} 更新</p>
            </div>
            <span className={row.published && !row.changed ? "text-sm text-success" : "text-sm text-ink-2"}>
              {teacherStatus(row)}
            </span>
            <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
          </Link>
        </li>)}
      </ul> : <div className="rounded-lg border border-rule px-5 py-8">
        <h2 className="font-medium">{teachers.length ? "该类型还没有简历" : "从第一份简历开始"}</h2>
        <p className="mt-2 text-ink-2">新增时可粘贴文字或导入文本文件，也能从已保存的科目介绍中复制。</p>
      </div>}
    </div>
  </>;
}
