import { describe, expect, it } from "vitest";
import { equation, equations, labOptions, motion } from "@/lib/lab";
import { latestReviews, period, reviewSchema, teacherExcerpt } from "@/lib/study";
import { applySchema } from "@/lib/feedback";
import { suggestLesson } from "@/lib/group-message";

describe("互动例题", () => {
  it("负系数、静止和初速度不为零时的解", () => {
    expect(equations.map(q => equation(q).solution)).toEqual([5, 7, -3]);
    expect(() => equation([0, 2, 1])).toThrow();
    expect(motion(2, 3, 4).distance).toBe(32);
    expect(motion(2, 1.5, 4).distance).toBe(20);
    expect(motion(0, 0, 0).distance).toBe(0);
  });
  it("共享参数限范围、步长和字段", () => {
    expect(labOptions({ lab: "motion", t: "1.25", v: "-1", a: "1.5", q: "99", token: "private" }))
      .toEqual({ physics: true, v: 2, a: 1.5, t: 4, q: 0 });
  });
});

describe("复测与学习回顾", () => {
  it("跨年保留连续 21 个日期，包含首尾", () => {
    const range = period("2026-01-08");
    expect(range.start).toBe("2025-12-19");
    expect(["2025-12-18", range.start, range.end, "2026-01-09"].map(range.includes)).toEqual([false, true, true, false]);
  });
  it("同题按复测日、当日记录序号取最新，课件版本隔离", () => {
    const rows = [{ deckId: 1, page: 0, date: "2026-01-03", id: 2 },
      { deckId: 1, page: 0, date: "2026-01-03", id: 3 },
      { deckId: 1, page: 0, date: "2026-01-01", id: 4 },
      { deckId: 2, page: 0, date: "2026-01-01", id: 5 }];
    expect([...latestReviews(rows).values()].map(r => r.id)).toEqual([3, 5]);
    expect(reviewSchema.safeParse({ ...rows[0], correct: "yes", note: "" }).success).toBe(false);
  });
  it("导出教师信息只取教学字段", () => {
    const profile = teacherExcerpt("📌 基本信息\n▪ 现在住址：示例地址\n▪ 专业：应用数学");
    expect(profile).toContain("应用数学");
    expect(profile).not.toContain("示例地址");
  });
  it("同日多节课没有明确时间时不猜，非法反馈不受理", () => {
    const rows = ["09:00", "15:00"].map((startTime, id) => ({
      id, date: "2026-12-12", startTime, endTime: "17:00", status: "planned" as const,
      hasPlan: false, hasNotes: false, topic: "",
    }));
    const input = { kind: "notes" as const, today: "2026-12-12", date: "2026-12-12", startTime: null };
    expect(suggestLesson(rows, input)).toBeNull();
    expect(suggestLesson(rows, { ...input, startTime: "15:00" })).toBe(1);
    expect(applySchema.safeParse({ itemId: -1 }).success).toBe(false);
  });
});
