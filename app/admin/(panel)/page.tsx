import Link from "next/link";
import { BookOpenCheck, CalendarPlus, ChevronDown, NotebookPen, Presentation, Share2, Upload, ContactRound, FileStack } from "lucide-react";
import { CopyButton } from "@/components/admin/buttons";
import { SubjectTag } from "@/components/subject-mark";
import { Button } from "@/components/ui/button";
import { shareUrl } from "@/lib/auth";
import { lessonStatusLabel } from "@/lib/labels";
import { hasNotes, lessonPhase, lessonWork } from "@/lib/lesson";
import { countPendingRequests, countPendingInbox, getStudent, listActivity, listLessonsBetween, listPastLessons, listFollowUps } from "@/lib/queries";
import { addDays, formatDateTime, formatDateWithWeekday, formatRelativeDate, formatTimeRange, nowTimeKey, todayKey } from "@/lib/time";
import { WorkQueue } from "./work-queue";

export default async function AdminHome({ searchParams }: PageProps<"/admin">) {
  const params = await searchParams;
  const stamp = new Date();
  const today = todayKey(stamp);
  const now = nowTimeKey(stamp);
  const since = addDays(today, -13);
  const student = getStudent();
  const followUps = listFollowUps().filter(r => !r.closedOn);
  const due = followUps.filter(r => r.due <= today);
  const rows = listPastLessons(today).flatMap(row => {
    const task = lessonWork(row, today, now);
    return task ? [{
      id: row.id, subject: row.subject.name, hue: row.subject.hue, teacher: row.subject.teacherName,
      date: row.date, start: row.startTime, end: row.endTime, version: row.updatedAt.getTime(),
      task, topic: row.topic, written: hasNotes(row),
    } as const] : [];
  });
  const upcoming = listLessonsBetween(today, addDays(today, 1))
    .filter(row => ["ongoing", "upcoming"].includes(lessonPhase(row, today, now)));
  const activity = listActivity(12);
  const link = shareUrl();
  const pending = countPendingRequests();
  const inbox = countPendingInbox();
  const all = params.range === "all";
  const scope = rows.filter(row => all || row.date >= since);
  const initial = params.queue === "notes" || params.queue === "verify" ? params.queue :
    scope.length && scope.every(row => row.task === "notes") ? "notes" : "verify";
  const selected = rows.find(row => row.id === Number(params.lesson) && row.task === initial && (all || row.date >= since));

  return (<>
      <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 has-[details[open]]:gap-y-2">
          <p className="tabular col-span-2 text-sm font-medium text-ink-2 wrap-anywhere">{formatDateWithWeekday(today)}　·　{student.name}的教务工作台</p>
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">今日待办</h1>
        <details className="group min-w-0 open:col-span-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium text-brand">
            <Share2 className="size-4" />分享档案
            <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <div className="rounded-lg border border-rule bg-surface p-4">
            <p className="text-ink-2">持有链接的人可以查看整份档案，请只发给家长和任课老师。</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 wrap-anywhere rounded-md bg-paper px-3 py-2 text-sm text-ink-2">{link}</code>
              <CopyButton value={link} />
            </div>
          </div>
        </details>
      </header>
      <Link href={due.length ? "/admin/insights#follow" : "/admin/insights"} className="mb-4 flex min-h-14 flex-wrap items-center justify-between gap-x-4 rounded-lg border border-rule bg-surface px-4 py-3 hover:border-brand">
        <span className="font-semibold text-brand">学情中心　→</span>
        <span className={"min-w-0 text-sm wrap-anywhere " + (due.length ? "font-medium text-warning" : "text-ink-2")}>
          {due.length ? "到期未处理 "+due.length+" 项　·　"+due[0].owner+"　"+due[0].due :
            followUps.length ? "待跟进 "+followUps.length+" 项　·　下次 "+followUps[0].due : "分科进展、测评与教务跟进"}
        </span>
      </Link>
      <WorkQueue key={String(params.queue) + "-" + String(params.lesson) + "-" + String(params.range)} rows={rows} initial={initial} initialAll={all} initialId={selected?.id} since={since} inbox={inbox} />
      <div className="mt-3 flex flex-wrap items-center gap-x-5">
        <Link href="/admin/requests" className="inline-flex min-h-11 items-center font-medium text-brand">演示预约 · {pending} 待联系</Link>
        <Link href="/materials/review" className="inline-flex min-h-11 items-center font-medium text-brand xl:hidden">学习报告</Link>
      </div>

      <section className="mt-5">
        <h2 className="text-lg font-semibold">常用操作</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          <Button asChild variant="outline"><Link href="/admin/lessons/new"><CalendarPlus />添加课程</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/lessons?filter=notes"><NotebookPen />录入纪要</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/upload"><Upload />上传资料</Link></Button>
          <Button asChild variant="outline" className="px-2"><Link href="/admin/courseware"><Presentation />备课与课件</Link></Button>
          <Button asChild><Link href="/admin/exams"><BookOpenCheck/>AI 备考</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/history"><FileStack/>历史补录</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/teachers"><ContactRound/>师资库</Link></Button>
        </div>
      </section>
      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="text-lg font-semibold">今明两天的安排</h2>
          {upcoming.length === 0 ? (
            <p className="mt-3 text-ink-2">今明两天暂无后续课程。</p>
          ) : (
            <ul className="mt-3 divide-y divide-rule border-y border-rule">
              {upcoming.map((lesson) => (
                <li key={lesson.id}>
                  <Link href={`/admin/lessons/${lesson.id}`} className="flex flex-wrap items-center gap-3 py-3 hover:bg-surface">
                    <SubjectTag name={lesson.subject.name} hue={lesson.subject.hue} />
                    <span className="tabular text-ink-2">{formatRelativeDate(lesson.date, today)} {formatTimeRange(lesson.startTime, lesson.endTime)}</span>
                    <span className="ml-auto text-sm text-ink-3">{lessonPhase(lesson, today, now) === "ongoing" ? "上课时间" : lessonStatusLabel(lesson.status)}</span>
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
                <li key={entry.id} className="flex gap-4 py-2.5 text-base wrap-anywhere">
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
