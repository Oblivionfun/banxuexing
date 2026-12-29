import { expect, it } from "vitest";
import {
  analyzeWindow,
  periodBounds,
  studyWindow,
  insightLink,
  suggestFollowUp,
  type StudySource,
} from "@/lib/insights";
import { approvedExcerpts, checkFindings, checkPlans } from "@/lib/insight-brief";
import { cleanStudyText } from "@/lib/exam";
import { focusTopics, markPaper, scoreChange } from "@/lib/assessment";
import { buildVectorExam } from "@/lib/exam-build";

const math = { id: 2, name: "数学", teacherName: "", hue: 245 };
const subjects = [math, { ...math, id: 3, name: "英语" }];
const scope = { end: "2024-03-02", days: 7, subjectId: 0 };
const empty: StudySource = { done: [], materials: [], group: [], revisits: [], assessments: [] };

it("历史补录可还原同科前后两次进度，跳过同日重复与只有作业的课堂", () => {
  const note = { subjectId: 2, category: "notes", title: "平面向量" };
  const data = {
    ...empty,
    materials: [
      { ...note, id: 1, date: "2024-02-25", note: "基底和线性运算" },
      { ...note, id: 2, date: "2024-02-26", note: "时态", subjectId: 3 },
      { ...note, id: 3, date: "2024-02-27", note: "坐标运算和模长" },
    ],
    group: [{ date: "2024-02-27", id: 5, subject: "数学", kind: "feedback", text: "坐标运算和模长" }],
    done: [{ id: 6, subjectId: 2, date: "2024-02-28", topic: "习题", summary: "", homework: "完成练习" }],
  };
  const view = analyzeWindow(data, subjects, scope);
  expect(view.recent.map((e) => e.detail)).toEqual(["坐标运算和模长", "基底和线性运算"]);
  expect(view.taught).toHaveLength(1);
  expect(view.rows).toHaveLength(5);
  expect(analyzeWindow(data, subjects, { ...scope, subjectId: 3 }).recent.map((e) => e.detail)).toEqual(["时态"]);
});

it("两个等长时段包含首尾，闰日、跨年和越界参数不会丢掉一天", () => {
  expect(periodBounds(scope)).toEqual({
    start: "2024-02-25",
    end: "2024-03-02",
    before: "2024-02-18",
    priorEnd: "2024-02-24",
  });
  expect(periodBounds({ ...scope, end: "2025-01-01" }).start).toBe("2024-12-26");
  expect(studyWindow("7", scope.end, "2", scope.end, subjects)).toEqual({ ...scope, subjectId: 2 });
  for (const day of ["2023-02-29", "2024-03-03", null]) {
    expect(studyWindow("0", day, "9", scope.end, subjects)).toEqual({ ...scope, days: 21 });
  }
  expect(insightLink(scope, { source: "A23", subjectId: 2, anchor: "arrange" })).toBe(
    "/admin/insights?end=2024-03-02&days=7&subject=2&from=A23#arrange",
  );
  expect(analyzeWindow(empty, subjects, scope)).toMatchObject({
    pending: 0,
    unresolved: [],
    rows: [],
    breakdown: [],
  });
});

it("只统计已上课，群作业、历史笔记和分科不明的反馈都不重复算课次", () => {
  const lesson = { subjectId: 2, summary: "", homework: "整理", topic: "向量" };
  const data = {
    ...empty,
    done: ["2024-02-17", "2024-02-18", "2024-02-25", "2024-03-03"].map((date, id) => ({
      ...lesson,
      id: id + 1,
      date,
    })),
    materials: [
      { subjectId: 3, id: 48, category: "notes", title: "2024-02-29 · 语法", note: "时态", date: "2024-02-29" },
    ],
    group: [
      { subject: "数学", kind: "assignment", text: "完成练习", id: 77, date: scope.end },
      { subject: "", kind: "feedback", text: "课堂反馈", id: 78, date: scope.end },
      { subject: "数学", kind: "plan", text: "下节课预习", id: 79, date: scope.end },
    ],
  };
  const result = analyzeWindow(data, subjects, scope);
  expect(result.rows.map((e) => e.key)).toEqual(["G78", "G77", "M48", "L3"]);
  expect(result.taught).toHaveLength(1);
  expect(result.missing).toHaveLength(1);
  expect(result.priorLessons).toEqual(1);
  expect(suggestFollowUp(result.rows[1], result).action).toContain("核实是否完成");
  expect(suggestFollowUp(result.rows[3], result).action).toContain("补充");
  expect(result.breakdown.find((x) => x.id === 3)?.feedback?.title).toBe("语法");
  expect(analyzeWindow(data, subjects, { ...scope, subjectId: 2 }).rows.map((r) => r.key)).toEqual(["G77", "L3"]);
});

it("只比较同卷的前次作答，复测按课件和题号去重，同日按后录入的结果为准", () => {
  const mark = { n: 1, max: 5, score: 0, topic: "模长" };
  const record = {
    date: scope.end,
    title: "练习",
    subjectId: 2,
    possible: 100,
    earned: 95,
    marks: [mark],
    examId: 7,
  };
  const review = { subjectId: 2, date: scope.end, deckId: 11, page: 1, correct: false, heading: "平行" };
  const data = {
    ...empty,
    assessments: [
      { ...record, id: 1, date: "2024-02-24" },
      { ...record, id: 3, marks: [{ ...mark, score: 5 }], earned: 100 },
      { ...record, id: 2, examId: 8 },
      { ...record, id: 4, examId: 8 },
      { ...record, id: 5, examId: 0, marks: [] },
    ],
    revisits: [
      { ...review, id: 1 },
      { ...review, id: 2, correct: true },
      { ...review, id: 3, page: 2 },
      { ...review, id: 4, deckId: 12 },
    ],
  };
  const result = analyzeWindow(data, subjects, scope);
  expect(result.regained).toBe(1);
  expect(result.pending).toBe(3);
  expect(result.unresolved.map((s) => s.row.key)).toEqual(["A4", "R4", "R3"]);
  expect(result.unresolved[0].description).toContain("连续两次失分");
  expect(suggestFollowUp(result.unresolved[0].row, result).action).toContain("第 1 题");
  expect(result.breakdown[0].pending).toBe(3);
});

it("逐题分值不可越界，综合题只记一次，按实际失分合并考点", () => {
  const paper = buildVectorExam(42, "提高", []);
  const full = paper.questions.map((q) => q.points);
  for (const bad of [
    full.slice(1),
    [-1, ...full.slice(1)],
    [6, ...full.slice(1)],
    [1.5, ...full.slice(1)],
    [null, ...full.slice(1)],
  ]) {
    expect(() => markPaper(paper, bad)).toThrow();
  }
  const marks = markPaper(paper, full);
  const first = marks
    .slice(0, 3)
    .map((m, i) => ({ ...m, score: i === 0 ? 4 : 1, topic: i ? "共线" : "模长与参数" }));
  expect(focusTopics(first)).toEqual([
    { topic: "共线", lost: 8, numbers: [2, 3] },
    { topic: "模长与参数", lost: 1, numbers: [1] },
  ]);
  expect(scoreChange([marks[0], first[1], marks[2]], first)).toEqual({ restored: [1, 3], repeated: [2] });
});

it("发送节选过滤未分科与群作业，模型不能添加事实、外链或伪造引用", () => {
  const row = {
    date: scope.end,
    subjectId: 2,
    title: "课堂小结",
    kind: "课堂",
    sourceId: 4,
    key: "L4",
    detail: "示例同学整理了向量的模。" + "计".repeat(460),
  };
  const excerpts = approvedExcerpts([row, { ...row, subjectId: 0 }, { ...row, kind: "群作业" }], subjects, (x) =>
    cleanStudyText(x, ["示例同学"]),
  );
  expect(excerpts).toHaveLength(1);
  expect(excerpts[0].text).not.toContain("示例同学");
  expect(excerpts[0].text.length).toBe(420);
  const q = { ref: 1, question: "能否独立完成计算？" };
  const plan = { ref: 1, action: "独立计算", check: "说明依据", quote: "虚构的未完成" };
  for (const bad of [[q, q], [{ ...q, ref: 2 }], [{ ...q, question: "肯定不会" }]]) {
    expect(() => checkFindings({ findings: bad }, excerpts)).toThrow();
  }
  const findings = checkFindings({ findings: [q] }, excerpts);
  for (const plans of [
    [],
    [plan, plan],
    [{ ...plan, ref: 2 }],
    [{ ...plan, action: "https://example.invalid" }],
  ]) {
    expect(() => checkPlans({ plans }, findings, excerpts)).toThrow();
  }
  expect(checkPlans({ plans: [plan] }, findings, excerpts)[0]).toEqual({
    key: "L4",
    question: q.question,
    action: plan.action,
    check: plan.check,
    quote: excerpts[0].text,
  });
});
