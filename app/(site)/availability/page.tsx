import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronDown, Clock3 } from "lucide-react";
import { cn } from "cn";
import { AvailabilityEditor } from "@/components/availability-editor";
import { SubjectSwatch } from "@/components/subject-mark";
import { summarizeWindows } from "@/lib/availability-summary";
import { getStudent, listAvailability, listSubjects } from "@/lib/queries";
import { teacherAddWindowAction, teacherRemoveWindowAction } from "./actions";

export const metadata: Metadata = { title: "填写可上课时间" };

export default async function AvailabilityPage({ searchParams }: PageProps<"/availability">) {
  const { subject: slug } = await searchParams;
  const subjects = listSubjects();
  const subject = subjects.find((item) => item.slug === slug);
  const windows = listAvailability();
  const student = getStudent();
  const studentRanges = summarizeWindows(windows.filter((row) => row.ownerType === "student"));
  const picker = (
    <nav aria-label="选择科目" className="grid grid-cols-3 gap-2 py-3 sm:grid-cols-4">
      {subjects.map((item) => (
        <Link
          key={item.id}
          href={`/availability?subject=${encodeURIComponent(item.slug)}`}
          scroll={false}
          aria-current={item.id === subject?.id ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-1.5 transition-colors duration-150",
            item.id === subject?.id
              ? "border-brand bg-brand-tint font-medium text-brand"
              : "border-rule-strong bg-surface text-ink hover:border-ink-3",
          )}
        >
          {item.id === subject?.id ? <Check aria-hidden className="size-4 shrink-0" /> : <SubjectSwatch hue={item.hue} />}
          <span className="break-all">{item.name}</span>
        </Link>
      ))}
    </nav>
  );

  const studentTimes = (
    <ul className="mt-1 grid gap-1 text-sm text-ink-2">
      {studentRanges.map(({ days, times }) => (
        <li key={days} className="grid grid-cols-[6rem_1fr] gap-2">
          <span>{days}</span><span className="tabular">{times}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold text-ink">老师可上课时间</h1>
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
          <Clock3 className="size-4" aria-hidden />北京时间（UTC+8）
        </p>
      </div>
      <p className="mt-2 text-ink-2">填写每周固定有空的时段。添加后立即保存，具体安排以课表为准。</p>

      {subject ? (
        <details key={subject.id} className="group mt-5 border-y border-rule">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-1 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <SubjectSwatch hue={subject.hue} />
              <strong className="break-all text-lg font-semibold text-ink">{subject.name}</strong>
              {subject.teacherName ? <span className="break-all text-sm text-ink-2">{subject.teacherName}</span> : null}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-sm text-brand">
              切换科目<ChevronDown aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-180" />
            </span>
          </summary>
          {picker}
        </details>
      ) : (
        <section className="mt-6">
          <h2 className="font-semibold text-ink">{slug ? "原科目已变更，请重新选择" : "请选择您教的科目"}</h2>
          {picker}
        </section>
      )}

      {studentRanges.length > 0 ? (
        <div className="mt-4 rounded-lg bg-paper px-4 py-3">
          {studentRanges.length > 2 ? (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
                {student.name}的可上课时间
                <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform duration-150 group-open:rotate-180" />
              </summary>
              {studentTimes}
            </details>
          ) : (
            <>
              <p className="text-sm font-medium text-ink">{student.name}的可上课时间</p>
              {studentTimes}
            </>
          )}
        </div>
      ) : null}

      {subject ? (
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1.5">
            <h2 className="break-all font-semibold text-ink">{subject.name}每周可上课时间</h2>
            <p className="text-sm text-ink-2">每周 {subject.weeklyLessons} 节 · 每节 {subject.lessonMinutes} 分钟</p>
          </div>
          <AvailabilityEditor
            key={subject.id}
            owner={subject.name}
            windows={windows.filter((row) => row.subjectId === subject.id)}
            addAction={teacherAddWindowAction.bind(null, subject.id)}
            removeAction={teacherRemoveWindowAction.bind(null, subject.id)}
            emptyText="还没有时段，请选择星期和起止时间。"
          />
        </section>
      ) : null}
    </div>
  );
}
