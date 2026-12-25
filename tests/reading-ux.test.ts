import { expect, it } from "vitest";
import { lessonPhase, lessonWork, readingFocus } from "@/lib/lesson";
import { filterMaterials } from "@/lib/material-search";
import { practiceToReview } from "@/lib/study";
import { assignmentSuggestions } from "@/lib/summary-parser";

const today = "2026-04-23";
const lesson: Parameters<typeof lessonWork>[0] = {
  status: "planned", startTime: "08:00", endTime: "09:30", date: today, summaryMd: "", homework: "", prep: "",
} as const;

it("北京时间到开始才显示上课，到结束才核实，取消、未来及进行中不催补", () => {
  expect(lessonPhase(lesson, today, "07:59")).toBe("upcoming");
  expect(lessonPhase(lesson, today, "08:00")).toBe("ongoing");
  expect(lessonWork(lesson, today, "09:29")).toBeNull();
  expect(lessonWork(lesson, today, "09:30")).toBe("verify");
  expect(lessonWork({ ...lesson, summaryMd: "已有原稿" }, today, "09:31")).toBe("verify");
  expect(lessonWork({ ...lesson, status: "cancelled" }, today, "09:30")).toBeNull();
  expect(lessonWork({ ...lesson, status: "done", homework: "  " }, today, "09:30")).toBe("notes");
  expect(lessonWork({ ...lesson, status: "done", homework: "预习" }, today, "09:30")).toBeNull();
  expect(lessonWork({ ...lesson, date: "2026-04-24" }, today, "22:00")).toBeNull();
});

it("首页优先今天未结束的课，今天最后一节结束后先看今天的反馈", () => {
  const done = { ...lesson, status: "done" } as const;
  const next = { ...lesson, date: "2026-04-25" };
  expect(readingFocus(lesson, done, today)).toBe(lesson);
  expect(readingFocus(next, done, today)).toBe(done);
  expect(readingFocus(next, { ...done, date: "2026-04-20" }, today)).toBe(next);
  const old = { ...done, date: "2026-04-20" };
  expect(readingFocus({ ...next, date: "2026-05-21" }, old, today)).toBe(old);
  expect(readingFocus(undefined, done, today)).toBe(done);
  expect(readingFocus(undefined, undefined, today)).toBeUndefined();
});

it("只有明确作业行能填入草稿，无、疑问和空标题都只作提示", () => {
  const raw = "作业完成得不错\n1. 布置作业：练习册第 6 页\n【下节准备】无。\n作业：\n课后作业：暂无\n作业：待定？";
  expect(assignmentSuggestions(raw).map(row => row.state)).toEqual(["suggest", "none", "check", "none", "check"]);
  expect(assignmentSuggestions(raw)[0]).toMatchObject({ field: "homework", value: "练习册第 6 页" });
});

it("复习优先未答对而非未练习，排除讲义和已通过，最多四道", () => {
  const rows = [{ page: 1 }, { page: 2, date: "2026-01-01", correct: false }, { page: 3, correct: true },
    { page: -1 }, { page: 4, date: "2026-01-02", correct: false }, { page: 5 }, { page: 6 }];
  expect(practiceToReview(rows).map(row => row.page)).toEqual([4, 2, 1, 5]);
});

it("资料按册名和文件名兼容空格全半角，类型与关键词须命中同一份文件", () => {
  const sets = [{ title: "单元检测", subjectId: 2, category: "paper", files: [
    { id: "photo", name: "封面.png", kind: "image" }, { id: "doc", name: "指数 Ａ 卷.pdf", kind: "pdf" },
  ] }, { title: "单元检测", subjectId: 1, category: "other", files: [] }] as const;
  const filter = (query: string, kind = "", subject = 2) => filterMaterials(sets.map(set => ({ ...set, files: [...set.files] })),
    [{ id: 2, name: "数学" }], query, subject, kind);
  expect(filter("指数a卷")[0].matched?.id).toBe("doc");
  expect(filter("指数a卷", "image")).toHaveLength(0);
  expect(filter("单元", "pdf")[0].preview?.id).toBe("doc");
  expect(filter("封面", "", 1)).toHaveLength(0);
  expect(filter("试卷")).toHaveLength(1);
  expect(filter("数学")).toHaveLength(1);
  expect(filter("单元", "", 0)).toHaveLength(2);
});
