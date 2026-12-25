import { describe, expect, it } from "vitest";
import { summarizeWindows } from "@/lib/availability-summary";
import { lessonConflict, scheduleChange, scheduleSelection } from "@/lib/schedule-check";
import { proposeSchedule } from "@/lib/scheduler";

const week = "2031-12-29";
const slot = { subjectId: 1, date: "2031-12-31", startTime: "09:00", endTime: "10:30" };
const availability = { weekday: 3, startTime: "08:30", endTime: "12:00" };
const teacher = { ...availability, subjectId: 1, ownerType: "subject" };
const student = { ...availability, subjectId: null, ownerType: "student" };
const subject = { weeklyLessons: 2, lessonMinutes: 90 };

describe("排课建议的服务端约束", () => {
  it("同一周可以跨年，但一节越界就拒绝整次提交", () => {
    const next = { ...slot, date: "2032-01-04" };
    expect(scheduleSelection.safeParse({ week, slots: [slot, next] }).success).toBe(true);
    for (const date of ["2031-12-28", "2032-01-05", "2031-12-32"]) {
      expect(scheduleSelection.safeParse({ week, slots: [slot, { ...next, date }] }).success).toBe(false);
    }
    expect(scheduleSelection.safeParse({ week: slot.date, slots: [slot] }).success).toBe(false);
    expect(scheduleSelection.safeParse({ week, slots: [{ ...slot, endTime: "09:00" }] }).success).toBe(false);
  });

  it("区分重复、跨科部分重叠、包含和首尾相接", () => {
    expect(lessonConflict(slot, [slot])).toBe("duplicate");
    const other = { ...slot, subjectId: 2 };
    expect(lessonConflict(slot, [{ ...other, startTime: "10:00", endTime: "11:30" }])).toBe("conflict");
    expect(lessonConflict(slot, [{ ...other, startTime: "08:00", endTime: "11:00" }])).toBe("conflict");
    expect(lessonConflict(slot, [{ ...other, startTime: "10:30", endTime: "12:00" }])).toBeUndefined();
  });

  it("重新核对课间、师生时段覆盖、科目设置及每周余量", () => {
    const other = { ...slot, subjectId: 2, startTime: "10:45", endTime: "12:00" };
    expect(scheduleChange(slot, [other], [student, teacher], subject)).toBeUndefined();
    expect(scheduleChange(slot, [{ ...other, startTime: "10:44" }], [student, teacher], subject)).toBe("break");
    expect(scheduleChange(slot, [], [teacher], subject)).toBe("availability");
    expect(scheduleChange(slot, [], [student, { ...teacher, endTime: "10:29" }], subject)).toBe("availability");
    expect(scheduleChange(slot, [], [student, { ...teacher, subjectId: 2 }], subject)).toBe("availability");
    expect(scheduleChange(slot, [], [student, teacher], { ...subject, lessonMinutes: 60 })).toBe("duration");
    expect(scheduleChange(slot, [{ ...slot, date: week }], [student, teacher], { ...subject, weeklyLessons: 1 })).toBe("weekly");
    expect(scheduleChange(slot, [{ ...other, subjectId: 1 }], [student, teacher], subject)).toBe("daily");
  });

  it("生成时计入当天已有的同科课和总课数", () => {
    const request = {
      weekStart: week,
      studentWindows: [student],
      subjects: [{ subjectId: 1, name: "示例", sessions: 1, minutes: 90, teacherWindows: [teacher] }],
    };
    const busy = { ...slot, startTime: "13:00", endTime: "14:00" };
    expect(proposeSchedule({ ...request, busy: [busy] }).slots).toEqual([]);
    const four = [2, 3, 4, 5].map((subjectId) => ({ ...busy, subjectId }));
    expect(proposeSchedule({ ...request, busy: four }).slots).toEqual([]);
    expect(proposeSchedule({ ...request, busy: four.slice(1) }).slots).toHaveLength(1);
  });
});

it("只合并相邻且时段完全相同的星期", () => {
  const rows = [3, 4, 6, 7].map((weekday) => ({ ...availability, weekday }));
  expect(summarizeWindows([...rows, { weekday: 7, startTime: "17:00", endTime: "19:00" }])).toEqual([
    { days: "周三至周四", times: "08:30–12:00" },
    { days: "周六", times: "08:30–12:00" },
    { days: "周日", times: "08:30–12:00、17:00–19:00" },
  ]);
});
