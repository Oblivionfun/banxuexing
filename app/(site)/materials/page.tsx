import type { Metadata } from "next";
import Link from "next/link";
import { SubjectSwatch } from "@/components/subject-mark";
import { MaterialGrid } from "@/components/site/material-grid";
import { WeChatDownloadHint } from "@/components/site/wechat-hint";
import { Button } from "@/components/ui/button";
import { listCourseware, listMaterialSets, listSubjects } from "@/lib/queries";
import { companionReportUpdatedAt } from "@/lib/services/companion-report";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "资料" };

export default function MaterialsPage() {
  const decks = listCourseware();
  const subjects = listSubjects();
  const sets = listMaterialSets();
  const report = companionReportUpdatedAt();
  const withSets = subjects.filter((subject) => sets.some((set) => set.subjectId === subject.id));

  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-ink">资料</h1>
        <p className="mt-1.5 text-ink-2">
          {sets.length === 0
            ? "工作人员上传后，课本、试卷等资料会按科目出现在这里。"
            : `共 ${sets.length} 册资料。点开可以看大图、下载原图或整册打包下载。`}
        </p>
      </header>

      <section className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-rule bg-surface p-5">
        <div><h2 className="text-lg font-semibold">学习报告</h2>
          <p className="mt-1 text-ink-2">选择任意连续 21 天，或按当前档案生成全年方案。</p></div>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href="/materials/review">21 天学习回顾</Link></Button>
          <Button asChild variant="outline"><a href="/api/reports/study?range=year">下载最新全年方案</a></Button>
        </div>
      </section>

      {decks.length > 0 && <section className="mb-8">
        <h2 className="mb-3 text-lg font-semibold">讲解与自测</h2>
        <div className="divide-y divide-rule rounded-lg border border-rule bg-surface">
          {decks.map(({ id, title }) => (
            <Link key={id} className="flex justify-between gap-3 p-4 font-medium text-brand wrap-anywhere"
              href={`/materials/courseware/${id}`}>{title}<span aria-hidden>→</span></Link>
          ))}
        </div>
      </section>}

      {report ? (
        <section aria-labelledby="companion-heading" className="mb-8 rounded-lg border border-rule bg-surface px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="companion-heading" className="text-lg font-semibold text-ink">高考全年陪伴方案</h2>
              <p className="mt-1 text-ink-2">更新于 {formatDateTime(report)}</p>
            </div>
            <Button asChild><a href="/api/reports/companion">下载陪伴方案 PDF</a></Button>
          </div>
          <WeChatDownloadHint />
        </section>
      ) : null}

      {withSets.length > 1 ? (
        <nav aria-label="按科目跳转" className="mb-8 flex flex-wrap gap-2">
          {withSets.map((subject) => (
            <a
              key={subject.id}
              href={`#subject-${subject.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-rule-strong bg-surface px-3.5 text-[0.9375rem] text-ink hover:border-ink-3"
            >
              <SubjectSwatch hue={subject.hue} />
              {subject.name}
            </a>
          ))}
        </nav>
      ) : null}

      <div className="space-y-12">
        {withSets.map((subject) => (
          <section key={subject.id} id={`subject-${subject.slug}`} className="scroll-mt-20">
            <div className="mb-3 flex items-baseline gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
                <SubjectSwatch hue={subject.hue} className="size-3" />
                {subject.name}
              </h2>
              <Link
                href={`/subjects/${subject.slug}?tab=materials`}
                className="ml-auto text-sm font-medium text-brand hover:underline"
              >
                按类别看
              </Link>
            </div>
            <MaterialGrid sets={sets.filter((set) => set.subjectId === subject.id)} />
          </section>
        ))}
      </div>
    </>
  );
}
