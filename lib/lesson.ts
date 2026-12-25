import { addDays } from "@/lib/time";
import type { Lesson } from "@/lib/db/schema";

/** 课后纪要写了任意一项（本节内容、作业、下节准备）。 */
export function hasNotes(lesson: Pick<Lesson, "summaryMd" | "homework" | "prep">): boolean {
  return Boolean(lesson.summaryMd.trim() || lesson.homework.trim() || lesson.prep.trim());
}

/** 课前计划写了任意一项（计划内容、课前准备）。 */
export function hasPlan(lesson: Pick<Lesson, "planMd" | "planPrep">): boolean {
  return Boolean(lesson.planMd || lesson.planPrep);
}

type ScheduleRow = Pick<Lesson, "date" | "startTime" | "endTime" | "status">;

/** 查看端和教务端按同一份北京时间判断课次。 */
export function lessonPhase(row: ScheduleRow, today: string, now: string) {
  if (row.status !== "planned") return row.status;
  if (row.date < today || (row.date === today && row.endTime <= now)) return "verify";
  return row.date === today && row.startTime <= now ? "ongoing" : "upcoming";
}

export function lessonWork(row: ScheduleRow & Parameters<typeof hasNotes>[0], today: string, now: string) {
  const phase = lessonPhase(row, today, now);
  if (phase === "verify") return "verify";
  if (phase === "done" && !hasNotes(row)) return "notes";
  return null;
}

/** 优先给出一周内的下一节课。今天最后一节课有反馈时，先看今天的反馈。 */
export function readingFocus<T extends ScheduleRow>(next: T | undefined, latest: T | undefined, today: string) {
  if (latest && next && next.date !== today && (latest.date === today || next.date > addDays(today, 7))) return latest;
  return next ?? latest;
}
