import { expect, it, vi } from "vitest";
import { assignmentDay, filterTranscript, parseLocalTranscript } from "@/lib/local-transcript";

const teacher = "示例老师";
const header = "示例老师 2026年12月27日 18:30:01";
const sentAt = Date.UTC(2026, 11, 27, 10, 30, 1);

it("待确认箱里的示例可直接粘贴，正文中的课堂时间不改变发送时间", () => {
  const body = "数学课后总结\n课后作业：第六页。\n上课时间： 19:00";
  expect(parseLocalTranscript("示例老师 2026-12-24 18:30:00\n" + body, teacher)).toEqual({
    messages: [{ body, sentAt: Date.UTC(2026, 11, 24, 10, 30) }],
    skipped: 0,
  });
});

it("整段补录只选择指定昵称，保留跨行正文与原发送时间", () => {
  const transcript = [
    "\uFEFF" + header,
    "今天学习了二次函数。",
    "课后作业：完成练习册第六页。",
    "示例老师助教 2026-12-27 18:31",
    "其他发言",
    "",
    "示例家长",
    "2026/12/27 18:32:15",
    "家长回复",
    "示例老师：",
    "2026/12/28 上午 12:03",
    "补充作业",
  ].join("\r\n");
  expect(parseLocalTranscript(transcript, teacher)).toEqual({
    messages: [
      { body: "今天学习了二次函数。\n课后作业：完成练习册第六页。", sentAt },
      { body: "补充作业", sentAt: Date.UTC(2026, 11, 27, 16, 3) },
    ],
    skipped: 2,
  });
  expect(parseLocalTranscript(transcript, "")).toEqual({ messages: [], skipped: 4 });
});

it("支持闰日、中文下午、全角时间冒号和不同分隔符", () => {
  for (const stamp of ["2024.2.29 13:15", "2024/02/29 13：15", "2024年2月29日 下午1:15", "2024-02-29 13:15:00"]) {
    expect(parseLocalTranscript(teacher + "\t" + stamp + "\n示例", teacher)).toEqual({
      messages: [{ body: "示例", sentAt: Date.UTC(2024, 1, 29, 5, 15) }],
      skipped: 0,
    });
  }
});

it("支持同一行时间在前的署名，不会把上一条正文当成署名", () => {
  const text = [header, "第一段", "2026-12-27 18:30:01 示例老师:", "第二段",
    "2026-12-27 18:30:01 家长：", "回复", "示例老师： 2026-12-27 18:30:01：", "第三段"].join("\n");
  expect(parseLocalTranscript(text, teacher)).toEqual({
    messages: ["第一段", "第二段", "第三段"].map(body => ({ body, sentAt })),
    skipped: 1,
  });
});

it("不以接收日期补全相对日期、单独时间或无效日期", () => {
  for (const stamp of ["昨天 18:42", "周二", "刚刚", "18:30", "12月28日 18:30", "2026-02-29 12:00",
    "2026/12/11 24:00", "2026/10/10 11:60", "2026-12-01 12:30:60", "2026年12月1日 下午13:00"]) {
    expect(parseLocalTranscript(teacher + " " + stamp + "\n无效消息", teacher)).toEqual({ messages: [], skipped: 1 });
  }
});

it("遇到缺失时间或格式混杂的发言会截断，不能把其他人的正文归到老师名下", () => {
  for (const other of ["其他人\n昨天 18:32", "其他人 18:32", "家长：收到", "示例家长", "其他人 2026年11月31日 11:11", "家长 2026/12/10 08:10: 收到"]) {
    const text = [header, "课堂反馈：请复习", other, "其他内容", header, "下一条"].join("\n");
    expect(parseLocalTranscript(text, teacher)).toEqual({
      messages: [{ body: "课堂反馈：请复习", sentAt }, { body: "下一条", sentAt }],
      skipped: 1,
    });
  }
});

it("无标题、空消息、附件、撤回、超长正文都不入箱，保留上限处的原文", () => {
  for (const body of ["[图片]", "[文件]示例.pdf", "[语音] 20秒", "示例老师撤回了一条消息", "", "a".repeat(8001)]) {
    expect(parseLocalTranscript(header + "\n" + body, teacher)).toEqual({ messages: [], skipped: 1 });
  }
  expect(parseLocalTranscript("无发言人和时间的文本", teacher)).toEqual({ messages: [], skipped: 1 });
  expect(parseLocalTranscript(" \n", teacher)).toEqual({ messages: [], skipped: 0 });
  const body = "文".repeat(8000);
  expect(parseLocalTranscript(header + "\n" + body, teacher).messages).toEqual([{ body, sentAt }]);
});

it("两种范围均过滤其他人和未来时间，教学范围进一步过滤日常消息", () => {
  const time = vi.spyOn(Date, "now").mockReturnValue(sentAt);
  try {
    const text = [
      "示例老师 2026-12-24 18:30:00", "数学课后总结", "课后作业：第六页。",
      "示例家长 2026-12-24 18:36:10", "作业收到",
      header, "已收到",
      "示例老师 2026-12-27 18:30:02", "本节课反馈",
      "示例老师 2026-12-28 00:00:00", "课前计划",
    ].join("\n");
    const lesson = { body: "数学课后总结\n课后作业：第六页。", sentAt: Date.UTC(2026, 11, 24, 10, 30) };
    expect(filterTranscript(text, teacher, "teaching")).toEqual({ messages: [lesson], skipped: 4 });
    expect(filterTranscript(text, teacher, "sender")).toEqual({
      messages: [lesson, { body: "已收到", sentAt }], skipped: 3,
    });
    for (const cue of ["课前", "课后", "课堂", "作业", "本节课", "下节课", "今天讲", "今天学"]) {
      expect(filterTranscript(header + "\n" + cue + "示例", teacher, "teaching").messages).toHaveLength(1);
    }
  } finally {
    time.mockRestore();
  }
});

it("跨时区投递以作业标题为准，不取正文中的收交日期", () => {
  expect(assignmentDay("2024.02.29.所有作业\n\n数学作业：第 4 页，3 月 2 日收")).toBe("2024-02-29");
  expect(assignmentDay("2025.02.29.所有作业")).toBeUndefined();
  expect(assignmentDay("数学作业：4月3日收")).toBeUndefined();
});
