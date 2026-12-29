import Link from "next/link";
import { ArrowRight, BookOpen, ChevronRight, FileText, FolderOpen } from "lucide-react";
import { ReviewList } from "@/components/site/review-list";
import { SubjectTag } from "@/components/subject-mark";
import { LessonBlock } from "@/components/site/lesson-block";
import { NotesTimeline } from "@/components/site/notes-timeline";
import { AssignmentList, RedPenHeading } from "@/components/site/red-pen";
import { WeekStrip } from "@/components/site/week";
import { Button } from "@/components/ui/button";
import { hasPlan, lessonPhase, readingFocus } from "@/lib/lesson";
import { materialCategoryLabel } from "@/lib/labels";
import { plainExcerpt } from "@/lib/text";
import {
  getStudent, latestGroupAssignmentDay, listLessonsBetween, listMaterialSets, listRecentAssignments, listRecentNotes,
  listUpcomingPlanPrep, nextPlannedLesson, type LessonWithSubject,
} from "@/lib/queries";
import {
  addDays, formatDateWithWeekday, formatMonthDay, formatRelativeDate, formatTimeRange, formatWeekRange,
  nowTimeKey, todayKey, weekDays, weekStart,
} from "@/lib/time";

const more = "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline";

function FocusLesson({ lesson, today, now }: { lesson: LessonWithSubject; today: string; now: string }) {
  const past = lesson.status === "done";
  const current = lessonPhase(lesson, today, now) === "ongoing";
  const excerpt = past ? lesson.summaryMd || lesson.homework || lesson.prep : lesson.planMd;
  const action = past ? "回看这节课" : hasPlan(lesson) ? "查看课前计划" : "查看课程详情";
  return <section aria-labelledby="focus-title">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-2">
      <span className="font-semibold text-brand">{past ? "最近一课" : current ? "上课时间" : "下一节课"}</span>
      <span>{past ? formatDateWithWeekday(lesson.date) : formatRelativeDate(lesson.date, today)}</span>
      {lesson.subject.teacherName && <span>{lesson.subject.teacherName}</span>}
    </div>
    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
      {!past && <p className="tabular shrink-0 text-2xl font-semibold tracking-tight sm:border-r sm:border-rule-strong sm:pr-5 xl:text-3xl">
        {formatTimeRange(lesson.startTime, lesson.endTime)}
      </p>}
      <div className="min-w-0">
        <SubjectTag name={lesson.subject.name} hue={lesson.subject.hue} />
        <h2 id="focus-title" className="mt-2 line-clamp-2 text-xl font-semibold text-ink wrap-anywhere sm:text-2xl">
          {lesson.topic || lesson.subject.name + (past ? "课堂纪要" : "课")}
        </h2>
      </div>
    </div>
    {!past && lesson.planPrep && <div className="mt-5 border-t border-rule pt-4">
      <RedPenHeading>课前准备</RedPenHeading>
      <p className="notebook mt-3 line-clamp-3 leading-8 whitespace-pre-line wrap-anywhere">{lesson.planPrep}</p>
    </div>}
    {excerpt && <p className="mt-4 line-clamp-3 max-w-[34em] text-base leading-relaxed text-ink-2 wrap-anywhere">
      {plainExcerpt(excerpt, 160)}
    </p>}
    <Button asChild className="mt-5 w-full sm:w-auto">
      <Link href={`/lessons/${lesson.id}`}>{action}<ArrowRight aria-hidden /></Link>
    </Button>
  </section>;
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { d } = await searchParams;
  const stamp = new Date();
  const today = todayKey(stamp);
  const now = nowTimeKey(stamp);
  const start = weekStart(today);
  const days = weekDays(start);
  const selected = typeof d === "string" && days.includes(d) ? d : today;
  const student = getStudent();
  const lessons = listLessonsBetween(start, addDays(start, 6));
  const dayLessons = lessons.filter(row => row.date === selected);
  const weekCount = lessons.filter(row => row.status !== "cancelled").length;
  const notes = listRecentNotes(today, 6);
  const next = nextPlannedLesson(today, now);
  const focus = readingFocus(next, notes[0], today);
  const previous = focus?.status === "planned" ? listRecentNotes(today, 1, focus.subjectId)[0] : undefined;
  const recent = notes.filter(row => row.id !== focus?.id && row.id !== previous?.id).slice(0, 4);
  const assignments = listRecentAssignments(today);
  const groupDay = latestGroupAssignmentDay();
  const prep = listUpcomingPlanPrep(today, now).filter(row => row.id !== focus?.id);
  const sets = listMaterialSets().filter(set => set.fileCount);
  const sameSubject = sets.filter(set => set.subjectId === focus?.subjectId);
  const related = (sameSubject.length ? sameSubject : sets).slice(0, 3);
  const hasTasks = Boolean(prep.length || assignments.length || (focus?.status === "planned" && focus.planPrep));

  return <>
    <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3">
        <p className="tabular col-span-2 text-sm font-medium text-ink-2 wrap-anywhere">
          {formatDateWithWeekday(today)}　·　{student.grade && student.grade + " · "}{student.name}的学习档案
        </p>
        <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">
          今天<span className="sr-only"> · {student.name}的学习档案</span>
        </h1>
      <Link className={more + " shrink-0"} href="/materials/review">学习回顾与方案<ChevronRight className="size-4" /></Link>
    </header>

    <div className="grid overflow-clip rounded-xl border border-rule-strong bg-surface lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <div role={hasTasks ? "region" : undefined} aria-label={hasTasks ? "老师最近布置" : undefined}
        className="min-w-0 px-5 py-6 sm:p-8 lg:p-9">
        {!lessons.length && <div className="-mt-3 mb-5 flex flex-wrap items-center justify-between gap-x-1 border-b border-rule pb-1">
          <h2 className="sr-only">本周课程</h2>
          <p className="text-sm text-ink-2">本周暂无排课 <span className="hidden min-[360px]:inline">· {formatWeekRange(start)}</span></p>
          <Link className={more} href="/schedule">完整课表<ChevronRight className="size-4" /></Link>
        </div>}
        {focus ? <FocusLesson lesson={focus} today={today} now={now} /> : <section>
          <h2 className="text-xl font-semibold">还没有可回看的纪要</h2>
          <p className="mt-2 text-ink-2">可以先查看课表和资料。课程纪要更新后，会显示在这里。</p>
          <Button asChild className="mt-5"><Link href="/materials"><FolderOpen />查看学习资料</Link></Button>
        </section>}
        {next && next !== focus && <Link href={`/lessons/${next.id}`} className="mt-4 flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-brand">
          下一节　{formatRelativeDate(next.date, today)} {next.startTime}　{next.subject.name}<ChevronRight className="size-4" />
        </Link>}
        {groupDay && <Link href="/assignments#group-assignments"
          className="mt-5 flex min-h-12 items-center gap-2 border-t border-rule pt-2 font-medium text-brand hover:underline">
          <span className="flex flex-1 flex-wrap items-baseline gap-x-3">
            最新群作业
            <span className="tabular text-sm font-normal text-ink-2"><time dateTime={groupDay.day}>{groupDay.day}</time> · {groupDay.count} 项</span>
          </span>
          <ChevronRight aria-hidden className="size-4 shrink-0" />
        </Link>}
        {previous &&
          <Link className="mt-6 block border-t border-rule pt-5" href={`/lessons/${previous.id}`}>
            <span className="flex items-center gap-3 font-semibold"><BookOpen className="size-4 text-brand" />上次课的要点
              <span className="text-sm font-normal text-ink-2">{formatMonthDay(previous.date)}</span>
              <ChevronRight className="ml-auto size-4" /></span>
            <span className="mt-2 line-clamp-2 text-ink-2 wrap-anywhere">{plainExcerpt(previous.summaryMd || previous.topic || previous.homework || previous.prep, 110)}</span>
          </Link>}
        {!!(assignments.length || prep.length) && <section className="mt-6 border-t border-rule pt-5">
          <RedPenHeading>老师最近布置</RedPenHeading>
          {[...prep, ...assignments].map(row => <article key={row.id} className="mt-3">
            <Link href={`/lessons/${row.id}`} className="flex min-h-11 items-center gap-2 text-sm text-ink-2">
              <SubjectTag name={row.subject.name} hue={row.subject.hue} />
              {row.status === "planned" ? formatRelativeDate(row.date, today) + "上课前" : formatMonthDay(row.date) + "布置"}
              <ChevronRight className="ml-auto size-4" />
            </Link>
            {row.status === "planned" ? <AssignmentList beforeClass={row.planPrep} /> :
              <AssignmentList homework={row.homework} prep={row.prep} />}
          </article>)}
        </section>}
      </div>

      <aside className="min-w-0 border-t border-rule bg-paper/70 px-4 py-4 sm:px-6 lg:border-t-0 lg:border-l">
        {!!lessons.length && <>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">本周课程</h2>
          <Link className={more} href="/schedule">完整课表<ChevronRight className="size-4" /></Link>
        </div>
        {!!weekCount && <p className="mb-2 text-sm text-ink-2">{formatWeekRange(start)}　·　共 {weekCount} 节</p>}
          <WeekStrip days={days} today={today} selected={selected} lessons={lessons} hrefFor={day => "/?d=" + day} />
          <div key={selected} className="reading-enter mt-2 space-y-2" aria-live="polite">
            {dayLessons.length ? dayLessons.map(row => <LessonBlock key={row.id} lesson={row} />) :
              <p className="py-2 text-sm text-ink-2">{formatRelativeDate(selected, today)}没有排课。</p>}
          </div>
        </>}
        {!!related.length && <section className={lessons.length ? "mt-3 border-t border-rule pt-3" : ""}>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{sameSubject.length ? focus?.subject.name + "资料" : "最近资料"}</h2>
            <Link href={sameSubject.length ? "/materials?subject=" + focus?.subjectId : "/materials"} className={more}>全部资料<ChevronRight className="size-4" /></Link>
          </div>
          {related.map(set => <Link key={set.id} className="group flex min-h-11 items-center gap-3 py-2" href={`/materials/${set.id}`}>
            <FileText className="size-5 shrink-0 text-brand" />
            <span className="min-w-0 flex-1"><span className="line-clamp-2 font-medium wrap-anywhere group-hover:text-brand">{set.title}</span>
              <span className="text-sm text-ink-2">{set.subject.name} · {materialCategoryLabel(set.category)} · {set.fileCount} 个文件</span></span>
            <ChevronRight className="size-4 shrink-0 text-ink-3" />
          </Link>)}
        </section>}
        <Link href="/assignments" className="mt-4 flex min-h-12 items-center justify-between border-t border-rule font-medium text-brand">
          历次作业与准备<ChevronRight className="size-4" />
        </Link>
      </aside>
    </div>

    <div className="mt-7 grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26rem]">
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">最近课程纪要</h2>
          <Link href="/subjects" className={more}>按科目查看<ChevronRight className="size-4" /></Link>
        </div>
        {recent.length ? <NotesTimeline lessons={recent} /> : <p className="mt-2 text-ink-2">{focus?.status === "done" ? "暂无更早的纪要。" : "上完课后，可以在这里回看老师的反馈。"}</p>}
      </section>
      <div>
        <ReviewList home />
        {student.intro && <section className="mt-4 border-t border-rule pt-4">
          <h2 className="font-semibold">学习档案</h2><p className="mt-2 text-ink-2 wrap-anywhere">{student.intro}</p>
        </section>}
      </div>
    </div>
  </>;
}
