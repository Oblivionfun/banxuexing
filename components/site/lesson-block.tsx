import Link from "next/link";
import { Ban, Check, Clock3 } from "lucide-react";
import { cn } from "cn";
import { lessonStatusLabel } from "@/lib/labels";
import { hasNotes, hasPlan, lessonPhase } from "@/lib/lesson";
import type { LessonWithSubject } from "@/lib/queries";
import { subjectStyle } from "@/lib/subjects";
import { formatTimeRange, nowTimeKey, todayKey } from "@/lib/time";

function StatusIcon({ status }: { status: LessonWithSubject["status"] }) {
  switch (status) {
    case "done":
      return <Check className="size-3.5" aria-hidden />;
    case "planned":
      return <Clock3 className="size-3.5" aria-hidden />;
    case "cancelled":
      return <Ban className="size-3.5" aria-hidden />;
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

/** 课表格子：学科浅底填满，一节课就是课程表上的一格。 */
export function LessonBlock({
  lesson,
  compact = false,
}: {
  lesson: LessonWithSubject;
  compact?: boolean;
}) {
  const cancelled = lesson.status === "cancelled";
  const notes = hasNotes(lesson);

  const phase = lessonPhase(lesson, todayKey(), nowTimeKey());
  const label = phase === "verify" ? "待确认" : phase === "ongoing" ? "上课时间" : lessonStatusLabel(lesson.status);
  if (compact) {
    return (
      <Link
        href={`/lessons/${lesson.id}`}
        style={subjectStyle(lesson.subject.hue)}
        aria-label={`${formatTimeRange(lesson.startTime, lesson.endTime)} ${lesson.subject.name} ${lesson.subject.teacherName} ${label}`}
        className={cn(
          "subj-tint block rounded-md px-2.5 py-2 transition-[filter] duration-150 hover:brightness-[0.97]",
          cancelled && "opacity-60",
        )}
      >
        <span className="flex items-center justify-between gap-1">
          <span className={cn("tabular text-sm font-medium subj-ink", cancelled && "line-through")}>
            {lesson.startTime}
          </span>
          <span className="subj-ink">
            <StatusIcon status={lesson.status} />
          </span>
        </span>
        <span className="mt-0.5 block truncate text-[0.9375rem] font-semibold text-ink">{lesson.subject.name}</span>
        {phase === "verify" && <span className="block text-sm subj-ink">待确认</span>}
        {lesson.subject.teacherName ? (
          <span className="block truncate text-sm text-ink-2">{lesson.subject.teacherName}</span>
        ) : null}
      </Link>
    );
  }

  return (
    <Link
      href={`/lessons/${lesson.id}`}
      style={subjectStyle(lesson.subject.hue)}
      className={cn(
        "subj-tint group block rounded-md px-3.5 py-3 transition-[filter] duration-150 hover:brightness-[0.97]",
        cancelled && "opacity-60",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "tabular text-sm font-medium tracking-[0.01em] subj-ink",
            cancelled && "line-through",
          )}
        >
          {formatTimeRange(lesson.startTime, lesson.endTime)}
        </span>
        <span className="inline-flex items-center gap-1 text-xs tracking-[0.02em] subj-ink">
          <StatusIcon status={lesson.status} />
          {label}
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-lg font-semibold text-ink">
          {lesson.subject.name}
        </span>
        {lesson.subject.teacherName ? (
          <span className="truncate text-sm text-ink-2">{lesson.subject.teacherName}</span>
        ) : null}
      </div>
      {lesson.topic ? <p className="mt-0.5 truncate text-base text-ink-2">{lesson.topic}</p> : null}
      {notes ? (
        <p className="mt-1.5 text-sm font-medium subj-ink">看纪要</p>
      ) : phase === "upcoming" && hasPlan(lesson) ? (
        <p className="mt-1.5 text-sm font-medium subj-ink">看课前计划</p>
      ) : null}
    </Link>
  );
}
