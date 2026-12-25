import "server-only";
import { STUDENT_ID, getDb } from "@/lib/db";
import { lessons } from "@/lib/db/schema";
import { listAvailability, listLessonsBetween, listSubjects, logActivity } from "@/lib/queries";
import { lessonConflict, scheduleChange, type SkipReason } from "@/lib/schedule-check";
import {
  proposeSchedule,
  type ProposedSlot,
  type SubjectRequest,
  type UnmetRequest,
} from "@/lib/scheduler";
import { addDays, daysBetween, formatMonthDay, isDateString, weekStart } from "@/lib/time";

export type ScheduleProposal = {
  weekStart: string;
  slots: (ProposedSlot & { subjectName: string; hue: number })[];
  unmet: UnmetRequest[];
  error?: string;
};

export type ScheduleRequest = { subjectId: number; sessions: number };

function activeSlots(start: string, end: string): ProposedSlot[] {
  return listLessonsBetween(start, end)
    .filter((lesson) => lesson.status !== "cancelled")
    .map(({ subjectId, date, startTime, endTime }) => ({ subjectId, date, startTime, endTime }));
}

export function proposeScheduleForWeek(anchor: string, requests?: ScheduleRequest[]): ScheduleProposal {
  if (!isDateString(anchor)) {
    return { weekStart: anchor, slots: [], unmet: [], error: "请选择要排的那一周" };
  }
  const start = weekStart(anchor);
  const windows = listAvailability();
  const subjects = listSubjects();
  const studentWindows = windows.filter((row) => row.ownerType === "student");
  if (studentWindows.length === 0) {
    return { weekStart: start, slots: [], unmet: [], error: "请先填写学生每周可以上课的时间" };
  }

  const busy = activeSlots(start, addDays(start, 6));
  const requestedIds = requests ? new Set(requests.map((request) => request.subjectId)) : null;
  const subjectRequests: SubjectRequest[] = subjects
    .filter((subject) => (requestedIds ? requestedIds.has(subject.id) : true))
    .map((subject) => ({
      subjectId: subject.id,
      name: subject.name,
      // 自动排课按周目标补缺，MCP 明确指定的节数仍表示本次请求量。
      sessions: requests?.find((request) => request.subjectId === subject.id)?.sessions ??
        Math.max(0, subject.weeklyLessons - busy.filter((slot) => slot.subjectId === subject.id).length),
      minutes: subject.lessonMinutes,
      teacherWindows: windows.filter((row) => row.ownerType === "subject" && row.subjectId === subject.id),
    }));

  const result = proposeSchedule({ weekStart: start, studentWindows, busy, subjects: subjectRequests });
  return {
    weekStart: start,
    unmet: result.unmet,
    slots: result.slots.map((slot) => {
      const subject = subjects.find((item) => item.id === slot.subjectId);
      return { ...slot, subjectName: subject?.name ?? "", hue: subject?.hue ?? 250 };
    }),
  };
}

export type SkippedSlot = ProposedSlot & { reason: SkipReason; subjectName: string };
export type ScheduleWriteResult = { created: number; ids: number[]; skipped: SkippedSlot[] };
export type ScheduleOutcome = { error: string } | (ScheduleWriteResult & { week: string });

/** 在同一写事务内取最新时段、检查冲突并写入。已插入的课同样占用后续候选时段。 */
function writeSlots(slots: ProposedSlot[], options: { proposalWeek?: string; allowOverlap?: boolean }): ScheduleWriteResult {
  const db = getDb();
  const subjects = listSubjects();
  const ids: number[] = [];
  const skipped: SkippedSlot[] = [];
  const { proposalWeek } = options;
  const windows = proposalWeek ? listAvailability() : null;
  const occupied = proposalWeek
    ? activeSlots(proposalWeek, addDays(proposalWeek, 6))
    : [...new Set(slots.map((slot) => slot.date))].flatMap((date) => activeSlots(date, date));

  for (const slot of slots) {
    const subject = subjects.find((item) => item.id === slot.subjectId);
    const conflict = lessonConflict(slot, occupied.filter((row) => row.date === slot.date));
    let reason: SkipReason | undefined;
    if (!subject) reason = "unknown_subject";
    else if (conflict === "duplicate" || (conflict && !options.allowOverlap)) reason = conflict;
    else if (windows) reason = scheduleChange(slot, occupied, windows, subject);
    if (reason) {
      skipped.push({ ...slot, subjectName: subject?.name ?? "原科目", reason });
      continue;
    }
    const inserted = db.insert(lessons)
      .values({ studentId: STUDENT_ID, ...slot, status: "planned" })
      .returning({ id: lessons.id })
      .get();
    ids.push(inserted.id);
    occupied.push(slot);
  }
  return { created: ids.length, ids, skipped };
}

export function applyScheduleSlots(
  slots: ProposedSlot[],
  options: { actor?: string; allowOverlap?: boolean; proposalWeek?: string } = {},
): ScheduleWriteResult {
  if (slots.length === 0 || slots.length > 80) throw new Error("没有可以加入的课程");
  if (options.proposalWeek && slots.some((slot) => weekStart(slot.date) !== options.proposalWeek)) {
    throw new Error("排课建议与目标周不一致，请重新生成");
  }
  return getDb().transaction(() => {
    const result = writeSlots(slots, options);
    logActivity({
      action: "schedule.apply",
      entityType: "lesson",
      entityId: slots[0].date,
      summary: `排课助手：加入 ${result.created} 节课${result.skipped.length ? `，${result.skipped.length} 节跳过` : ""}`,
      actor: options.actor,
    });
    return result;
  }, { behavior: "immediate" });
}

export function copyScheduleWeek(from: string, to: string): ScheduleOutcome {
  return getDb().transaction(() => {
    const offset = daysBetween(from, to);
    const slots = activeSlots(from, addDays(from, 6))
      .map((slot) => ({ ...slot, date: addDays(slot.date, offset) }));
    if (!slots.length) return { error: "来源周没有可以复制的课程" };
    const result = writeSlots(slots, {});
    logActivity({
      action: "lesson.copyWeek",
      entityType: "lesson",
      entityId: to,
      summary: `复制课表：${formatMonthDay(from)} 那周 → ${formatMonthDay(to)} 那周，新增 ${result.created} 节，跳过 ${result.skipped.length} 节`,
    });
    return { ...result, week: to };
  }, { behavior: "immediate" });
}
