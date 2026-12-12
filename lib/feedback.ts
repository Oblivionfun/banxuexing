import { z } from "zod";
import { isDateString, isTimeString, toMinutes } from "@/lib/time";

export const applySchema = z
  .object({
    itemId: z.number().int().positive().optional(),
    kind: z.enum(["plan", "notes"]),
    subjectId: z.number().int().positive("请选择科目"),
    lessonId: z.number().int().positive().nullable(),
    date: z.string().refine(isDateString, "请选择日期"),
    startTime: z.string(),
    endTime: z.string(),
    topic: z.string().trim().max(100, "主题最多 100 字"),
    planMd: z.string().trim().max(10000, "内容太长了"),
    planPrep: z.string().trim().max(5000, "内容太长了"),
    summary: z.string().trim().max(20000, "内容太长了"),
    homework: z.string().trim().max(5000, "内容太长了"),
    prep: z.string().trim().max(5000, "内容太长了"),
    teacherName: z.string().trim().max(20, "老师称呼最多 20 字"),
  })
  .superRefine((data, ctx) => {
    if (data.lessonId !== null) return;
    if (!isTimeString(data.startTime)) ctx.addIssue({ code: "custom", path: ["startTime"], message: "请填写开始时间" });
    if (!isTimeString(data.endTime)) ctx.addIssue({ code: "custom", path: ["endTime"], message: "请填写结束时间" });
    else if (isTimeString(data.startTime) && toMinutes(data.endTime) <= toMinutes(data.startTime)) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "结束时间要晚于开始时间" });
    }
  });

export type ApplyInput = z.input<typeof applySchema>;

export type ApplyResult =
  | { ok: true; lessonId: number; message: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

