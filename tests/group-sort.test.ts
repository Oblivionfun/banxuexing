import { describe, expect, it } from "vitest";
import { sortGroupMessage } from "@/lib/group-sort";

const sentDay = "2026-12-23";
const example = [
  "2026.12.22.所有作业",
  "政治作业:学案第二页填表",
  "语文作业：",
  "1.阅读第12页，摘抄重点。",
  "2.背诵第一段，课上抽查。",
  "英语今日作业：词汇U2练习+完型",
  "数学作业:",
  "1.《课后练习》第31-33页；",
  "2.更正《课后练习》第25-30页；",
  "3.章末测试卷，1月4日收。",
  "化学作业:小测卷",
];

describe("企业微信自动分拣", () => {
  it("一条五科消息生成八个独立作业项，跨年截止日只属于数学第3项", () => {
    const entries = sortGroupMessage(example.join("\r\n\r\n"), sentDay);
    expect(entries.map(entry => entry.subject)).toEqual(["政治", "语文", "语文", "英语", "数学", "数学", "数学", "化学"]);
    expect(entries.every(entry => entry.day === "2026-12-22" && entry.kind === "assignment")).toBe(true);
    expect(entries.map(entry => entry.text)).toEqual([
      "学案第二页填表", example[3], example[4], "词汇U2练习+完型", example[7], example[8], example[9], "小测卷",
    ]);
    expect(entries.map(entry => entry.due)).toEqual(["", "", "", "", "", "", "2027-01-04", ""]);
  });

  it("读取中英文冒号、空行、括号标签和汇总内的科目简写", () => {
    const raw = "2026年12月21日所有作业：\n 数学：第2页\n【语文作业】朗读三遍\n\n【英语】本周单词";
    expect(sortGroupMessage(raw, sentDay)).toEqual([
      { kind: "assignment", day: "2026-12-21", subject: "数学", text: "第2页", due: "" },
      { kind: "assignment", day: "2026-12-21", subject: "语文", text: "朗读三遍", due: "" },
      { kind: "assignment", day: "2026-12-21", subject: "英语", text: "本周单词", due: "" },
    ]);
  });

  it("教材名和省略冒号的听写分科，明天以作业标题为准", () => {
    const raw = "2025.11.25.所有作业\n物理作业:伴你学匀变速运动\n\n英语明天听写模块词汇";
    expect(sortGroupMessage(raw, "2025-11-26")).toEqual([
      { kind: "assignment", day: "2025-11-25", subject: "物理", text: "伴你学匀变速运动", due: "" },
      { kind: "assignment", day: "2025-11-25", subject: "英语", text: "明天听写模块词汇", due: "2025-11-26" },
    ]);
  });

  it("教材名和听写不能单独触发入账，其他科目闲聊不挂到上一科", () => {
    for (const text of ["英语明天听写模块词汇", "伴你学匀变速运动"]) {
      expect(sortGroupMessage(text, sentDay)[0].kind).toBe("other");
    }
    for (const text of ["英语昨天听写过了", "英语明天听写取消", "英语明天听写哪些词？"]) {
      const entries = sortGroupMessage("所有作业\n物理作业:伴你学匀变速运动\n" + text, sentDay);
      expect(entries.map(item => item.kind)).toEqual(["assignment", "other"]);
    }
  });

  it("在同一条课后反馈中分离明确布置的作业，继承原文的唯一科目", () => {
    expect(sortGroupMessage("数学课后反馈\n今天学了函数图像。\n课后作业：完成P28第3题。", sentDay)).toEqual([
      { kind: "feedback", subject: "数学", day: sentDay, text: "数学课后反馈\n今天学了函数图像。", due: "" },
      { kind: "assignment", subject: "数学", day: sentDay, text: "完成P28第3题。", due: "" },
    ]);
  });

  it("同一行分科、分题，保留原始编号和小数点", () => {
    expect(sortGroupMessage("数学作业:1.完成1.2练习；2.阅读P42。语文作业：背诵", sentDay)
      .map(({ subject, text }) => [subject, text])).toEqual([
      ["数学", "1.完成1.2练习；"], ["数学", "2.阅读P42。"], ["语文", "背诵"],
    ]);
  });

  it("作业后面的聊天内容不延续到公开条目", () => {
    const raw = "物理作业：整理错题\n今晚有空\n加我微信讨论第3题\n私聊作业本的内容";
    const tasks = sortGroupMessage(raw, sentDay).filter(item => item.kind === "assignment");
    expect(tasks).toEqual([{ kind: "assignment", subject: "物理", day: sentDay, text: "整理错题", due: "" }]);
  });

  it.each([
    ["练习册第3-5页，1月3日提交", "2027-01-03"],
    ["复习课文，1 月 3 日 收", "2027-01-03"],
    ["朗读，截止时间：2026-12-25", "2026-12-25"],
    ["补齐错题，明天早上交", "2026-12-24"],
    ["预习导学案，周五交", "2026-12-25"],
    ["摘抄两段，下周五收", "2027-01-01"],
    ["完成1月3日的练习卷", ""],
    ["复习章节1.2", ""],
    ["练习册P12-15", ""],
    ["限时练习，2月30号收", ""],
    ["整理本，1月3日收，1月4日交", ""],
  ])("作业原话“%s”按收取要求提取日期", (text, due) => {
    expect(sortGroupMessage("今日作业：" + text, sentDay)).toEqual([
      { kind: "assignment", subject: "", day: sentDay, text, due },
    ]);
  });

  it.each([
    ["物理课前计划：复习第一章", "plan", "物理"],
    ["本节课反馈：今天讲了勾股定理。", "feedback", ""],
    ["明天改到七点", "schedule", ""],
    ["英语课明天推迟到晚上八点", "schedule", "英语"],
    ["上条第 3 题不用做", "correction", ""],
    ["数学作业改到周五交", "correction", "数学"],
    ["作业已收到", "other", ""],
    ["数学作业：无", "other", "数学"],
    ["作业：做完了吗？", "other", ""],
    ["作业：今天不用做练习", "correction", ""],
    ["数学作业第3项取消", "correction", "数学"],
    ["课后反馈：请私聊我", "other", ""],
    ["作业：练习册做完了吗", "other", ""],
    ["作业：完成后把学号发我", "other", ""],
    ["作业：请私聊我", "other", ""],
    ["语文和英语作业都完成了吗？", "other", ""],
  ])("非作业通知“%s”保留原文，不能当作家长待办", (text, kind, subject) => {
    expect(sortGroupMessage(text, sentDay)).toEqual([{ kind, subject, day: sentDay, text, due: "" }]);
  });

  it("不把空白、无日期的消息或空标题变成作业", () => {
    expect(sortGroupMessage(" \n ", sentDay)).toEqual([]);
    expect(sortGroupMessage("作业：阅读", "2026-13-30")).toEqual([]);
    expect(sortGroupMessage("数学作业：", sentDay)[0].kind).toBe("other");
  });
});
