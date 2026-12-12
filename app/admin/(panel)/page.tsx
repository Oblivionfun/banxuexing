import Link from "next/link";
import { Presentation, CalendarPlus, NotebookPen, Upload, Share2, ChevronDown, ArrowUpRight } from "lucide-react";
import { CopyButton } from "@/components/admin/buttons";
import { OverviewBanner } from "@/components/site/overview-banner";
import { SubjectTag } from "@/components/subject-mark";
import { Button } from "@/components/ui/button";
import { shareUrl } from "@/lib/auth";
import { lessonStatusLabel } from "@/lib/labels";
import { countPendingRequests, listInbox, getStudent, listActivity, listLessonsBetween } from "@/lib/queries";
import { addDays, formatDateTime, formatRelativeDate, formatTimeRange, todayKey } from "@/lib/time";

export default function AdminHome() {
  const today = todayKey();
  const student = getStudent();
  const upcoming = listLessonsBetween(today, addDays(today, 1)).filter(
    (lesson) => lesson.status !== "cancelled",
  );
  const missingNotes = listLessonsBetween(addDays(today, -14), today).filter(
    (lesson) =>
      lesson.status !== "cancelled" &&
      (lesson.date < today || lesson.status === "done") &&
      !lesson.summaryMd &&
      !lesson.homework &&
      !lesson.prep,
  );
  const activity = listActivity(12);
  const link = shareUrl();
  const pending = countPendingRequests();

  return (
    <>
      <OverviewBanner title={student.name + "的教务工作台"}>
        <p>今明两天 {upcoming.length} 节课 · {missingNotes.length} 节待补纪要</p>
      </OverviewBanner>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <Link className="flex min-h-11 items-center gap-2 font-medium text-brand" href="/admin/requests">
          演示预约 · {pending} 待联系 <ArrowUpRight className="size-4" />
        </Link>
        <Link className="flex min-h-11 items-center font-medium text-brand" href="/admin/inbox">待确认箱 · {listInbox().length} 条</Link>
        <Link className="flex min-h-11 items-center font-medium text-brand" href="/materials/review">学习报告</Link>
        <details className="group min-w-0 open:w-full">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-brand">
            <Share2 className="size-4" />分享档案
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="rounded-lg border border-rule bg-surface p-4">
            <p className="text-ink-2">持有链接的人可以查看整份档案，请只发给家长和任课老师。</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 truncate rounded-md bg-paper px-3 py-2 text-sm text-ink-2">{link}</code>
              <CopyButton value={link} />
            </div>
          </div>
        </details>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Button asChild size="lg" variant="outline">
          <Link href="/admin/courseware"><Presentation />AI 备课</Link>
        </Button>
        <Button asChild size="lg">
          <Link href="/admin/upload">
            <Upload />
            上传资料
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/admin/lessons?filter=notes">
            <NotebookPen />
            录入课程纪要
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/admin/lessons/new">
            <CalendarPlus />
            添加课程
          </Link>
        </Button>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold text-ink">待补纪要</h2>
          <p className="mt-1 text-sm text-ink-3">最近两周已经上过、但还没有写纪要的课</p>
          {missingNotes.length === 0 ? (
            <p className="mt-4 text-ink-2">都写好了。</p>
          ) : (
            <ul className="mt-3 divide-y divide-rule border-y border-rule">
              {missingNotes.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={`/admin/lessons/${lesson.id}`}
                    className="flex items-center gap-3 py-3 hover:bg-surface"
                  >
                    <SubjectTag name={lesson.subject.name} hue={lesson.subject.hue} />
                    <span className="tabular text-ink-2">
                      {formatRelativeDate(lesson.date, today)}{" "}
                      {formatTimeRange(lesson.startTime, lesson.endTime)}
                    </span>
                    <span className="ml-auto text-sm font-medium text-brand">写纪要</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <h2 className="mt-10 text-lg font-semibold text-ink">今天和明天的课</h2>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-ink-2">
              今天和明天没有排课。
              <Link href="/admin/lessons/new" className="ml-1 text-brand underline">
                添加课程
              </Link>
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-rule border-y border-rule">
              {upcoming.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={`/admin/lessons/${lesson.id}`}
                    className="flex items-center gap-3 py-3 hover:bg-surface"
                  >
                    <SubjectTag name={lesson.subject.name} hue={lesson.subject.hue} />
                    <span className="tabular text-ink-2">
                      {formatRelativeDate(lesson.date, today)}{" "}
                      {formatTimeRange(lesson.startTime, lesson.endTime)}
                    </span>
                    <span className="ml-auto text-sm text-ink-3">
                      {lessonStatusLabel(lesson.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="text-lg font-semibold text-ink">最近操作</h2>
          {activity.length === 0 ? (
            <p className="mt-3 text-ink-2">还没有任何操作。先上传一份资料试试。</p>
          ) : (
            <ol className="mt-3 divide-y divide-rule border-y border-rule">
              {activity.map((entry) => (
                <li key={entry.id} className="flex gap-4 py-2.5 text-[0.9375rem]">
                  <time className="tabular w-28 shrink-0 text-sm text-ink-3">
                    {formatDateTime(entry.at)}
                  </time>
                  <span className="flex min-w-0 flex-wrap items-center gap-2 text-ink-2">
                    {entry.actor !== "工作人员" ? (
                      <span className="rounded bg-brand-tint px-1.5 py-0.5 text-xs font-medium text-brand">
                        {entry.actor === "官网访客" ? "官网" : "AI"}
                      </span>
                    ) : null}
                    <span>{entry.summary}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}
