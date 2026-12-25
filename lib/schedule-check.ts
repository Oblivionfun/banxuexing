import { z } from "zod";
import type { ProposedSlot, WeeklyWindow } from "@/lib/scheduler";
import { addDays, isDateString, isoWeekday, isTimeString, toMinutes, weekStart } from "@/lib/time";

export const scheduleSelection = z
  .object({
    week: z.string().refine(isDateString),
    slots: z.array(z.object({
      subjectId: z.number().int().positive(),
      date: z.string().refine(isDateString),
      startTime: z.string().refine(isTimeString),
      endTime: z.string().refine(isTimeString),
    }).refine((slot) => slot.startTime < slot.endTime)).min(1).max(80),
  })
  .refine(({ week, slots }) => isDateString(week) && week === weekStart(week) &&
    slots.every((slot) => slot.date >= week && slot.date <= addDays(week, 6)));

export type SkipReason =
  | "unknown_subject" | "duplicate" | "conflict" | "break"
  | "availability" | "duration" | "daily" | "weekly";

export function lessonConflict(slot: ProposedSlot, sameDay: ProposedSlot[]) {
  if (sameDay.some((row) => row.subjectId === slot.subjectId && row.startTime === slot.startTime)) {
    return "duplicate";
  }
  if (sameDay.some((row) => row.startTime < slot.endTime && slot.startTime < row.endTime)) {
    return "conflict";
  }
}

type Window = WeeklyWindow & { ownerType: string; subjectId: number | null };

/** 自动排课在写入前复查。常规复制只检查重叠，保留原课表的作息。 */
export function scheduleChange(
  slot: ProposedSlot,
  week: ProposedSlot[],
  windows: Window[],
  subject: { weeklyLessons: number; lessonMinutes: number },
): SkipReason | undefined {
  const sameDay = week.filter((row) => row.date === slot.date);
  const start = toMinutes(slot.startTime);
  const end = toMinutes(slot.endTime);
  if (sameDay.some((row) => toMinutes(row.startTime) < end + 15 && start < toMinutes(row.endTime) + 15)) {
    return "break";
  }
  if (sameDay.length >= 4 || sameDay.some((row) => row.subjectId === slot.subjectId)) return "daily";
  if (week.filter((row) => row.subjectId === slot.subjectId).length >= subject.weeklyLessons) return "weekly";
  if (end - start !== subject.lessonMinutes) return "duration";

  const available = windows.filter((row) =>
    row.weekday === isoWeekday(slot.date) && row.startTime <= slot.startTime && row.endTime >= slot.endTime,
  );
  if (!available.some((row) => row.ownerType === "student") ||
      !available.some((row) => row.ownerType === "subject" && row.subjectId === slot.subjectId)) {
    return "availability";
  }
}
