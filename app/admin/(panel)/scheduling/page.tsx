import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { AvailabilityEditor } from "@/components/availability-editor";
import { CopyButton } from "@/components/admin/buttons";
import { PageHeader } from "@/components/admin/page-header";
import { SubjectSwatch } from "@/components/subject-mark";
import { shareUrl } from "@/lib/auth";
import { summarizeWindows } from "@/lib/availability-summary";
import { listAvailability, listSubjects } from "@/lib/queries";
import { addDays, isDateString, isoWeekday, todayKey, weekStart } from "@/lib/time";
import { addWindowAction, removeWindowAction } from "../../schedule-actions";
import { ProposalPanel } from "./proposal-panel";

export const metadata: Metadata = { title: "排课助手" };

export default async function SchedulingPage({ searchParams }: PageProps<"/admin/scheduling">) {
  const { w } = await searchParams;
  const windows = listAvailability();
  const studentWindows = windows.filter((row) => row.ownerType === "student");
  const subjects = listSubjects().map((subject) => ({
    ...subject,
    windows: windows.filter((row) => row.subjectId === subject.id),
  }));
  const today = todayKey();
  const defaultWeek = typeof w === "string" && isDateString(w)
    ? weekStart(w)
    : addDays(weekStart(today), isoWeekday(today) >= 5 ? 7 : 0);
  const active = subjects.filter((subject) => subject.weeklyLessons > 0);
  const ready = active.filter((subject) => subject.windows.length > 0);
  const studentSummary = summarizeWindows(studentWindows).map(({ days, times }) => `${days} ${times}`).join("，");

  return (
    <>
      <PageHeader title="排课助手" description="按各科每周目标补排课程。核对并勾选后，才会加入课表。" />
      <div className="grid items-start gap-9 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12">
        <ProposalPanel
          key={defaultWeek}
          defaultWeek={defaultWeek}
          revision={windows.map((row) => row.id).join(",")}
          studentCount={studentWindows.length}
          readyCount={ready.length}
          subjectCount={active.length}
        />

        <section id="availability" className="min-w-0 scroll-mt-4">
          <h2 className="text-lg font-semibold text-ink">每周可上课时间</h2>
          <p className="mt-1 text-sm text-ink-2">展开可修改时段，修改后请重新生成建议。</p>
          <details className="group mt-4 border-y border-rule">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="font-medium text-ink">学生</span>
                <span className="tabular mt-0.5 block truncate text-sm text-ink-2">{studentSummary || "请先添加可上课时间"}</span>
              </span>
              <span className="shrink-0 text-sm text-ink-2">{studentWindows.length} 个时段</span>
              <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180" />
            </summary>
            <div className="pb-5">
              <AvailabilityEditor
                owner="学生"
                windows={studentWindows}
                addAction={addWindowAction.bind(null, null)}
                removeAction={removeWindowAction.bind(null, null)}
              />
            </div>
          </details>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-2 [&_button]:min-h-11">
            <h3 className="font-semibold text-ink">各科老师</h3>
            <CopyButton value={shareUrl("/availability")} label="复制通用填写链接" />
          </div>
          <p className="mt-2 mb-3 text-sm text-ink-2">
            展开科目可复制预选链接。链接共用查看权限，老师仍可切换科目。
          </p>
          <div className="divide-y divide-rule border-y border-rule">
            {subjects.map((subject) => (
              <details key={subject.id} id={`subject-${subject.id}`} className="group scroll-mt-4">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
                  <SubjectSwatch hue={subject.hue} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="break-all font-medium text-ink">{subject.name}</span>
                      {subject.teacherName ? <span className="break-all text-sm text-ink-2">{subject.teacherName}</span> : null}
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-3">
                      {subject.weeklyLessons ? `每周 ${subject.weeklyLessons} 节 · ${subject.lessonMinutes} 分钟/节` : "本学科暂不自动排课"}
                    </span>
                  </span>
                  {subject.windows.length ? (
                    <span className="shrink-0 text-sm text-ink-2">{subject.windows.length} 个时段</span>
                  ) : (
                    <span className="shrink-0 text-sm text-warning">未填写</span>
                  )}
                  <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180" />
                </summary>
                <div className="space-y-3 pb-5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 [&_button]:h-auto [&_button]:min-h-11 [&_button]:max-w-full [&_button]:break-all [&_button]:whitespace-normal">
                    <CopyButton
                      value={shareUrl(`/availability?subject=${encodeURIComponent(subject.slug)}`)}
                      label={`复制${subject.name}填写链接`}
                    />
                    <Link href={`/admin/subjects/${subject.id}`} className="inline-flex min-h-11 items-center text-sm text-brand hover:underline">
                      修改节数和时长
                    </Link>
                  </div>
                  <AvailabilityEditor
                    owner={subject.name}
                    windows={subject.windows}
                    addAction={addWindowAction.bind(null, subject.id)}
                    removeAction={removeWindowAction.bind(null, subject.id)}
                    emptyText="老师还没有填写，也可在这里代填。"
                  />
                </div>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
