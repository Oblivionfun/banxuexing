"use server";

import { applyFeedback } from "@/lib/services/feedback";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { applySchema, type ApplyResult } from "@/lib/feedback";
import { structureGroupMessageWithAi } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";
import { isAiConfigured } from "@/lib/env";
import { fieldErrorsOf } from "@/lib/form";
import {
  parseGroupMessage,
  suggestLesson,
  type LessonCandidate,
  type ParsedGroupMessage,
} from "@/lib/group-message";
import { hasNotes, hasPlan } from "@/lib/lesson";
import { inboxResultLabel, inboxStatus } from "@/lib/inbox-status";
import { getInboxItem, listLessonsAround, listSubjects } from "@/lib/queries";
import { isDateString, todayKey } from "@/lib/time";

export type ImportCandidate = LessonCandidate & { version: number };

const reviewSchema = applySchema.safeExtend({
  version: z.number().int().optional(),
  overwrite: z.boolean().default(false),
  updateTeacher: z.boolean().default(false),
  previousTeacher: z.string().optional(),
});

export type AnalyzeResult =
  | {
      ok: true;
      parsed: ParsedGroupMessage;
      engine: "ai" | "rules";
      note?: string;
      candidates: ImportCandidate[];
      suggestedLessonId: number | null;
    }
  | { ok: false; error: string };

function lessonCandidates(subjectId: number, date: string): ImportCandidate[] {
  return listLessonsAround(subjectId, date).map((lesson) => ({
    id: lesson.id,
    version: lesson.updatedAt.getTime(),
    date: lesson.date,
    startTime: lesson.startTime,
    endTime: lesson.endTime,
    status: lesson.status,
    topic: lesson.topic,
    hasPlan: hasPlan(lesson),
    hasNotes: hasNotes(lesson),
  }));
}

export async function analyzeGroupMessageAction(raw: string, itemId?: number): Promise<AnalyzeResult> {
  await requireAdmin();
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return { ok: false, error: "请先粘贴老师在群里发的消息" };
  if (text.length > 8000) return { ok: false, error: "内容太长了，请一次粘贴一条消息" };

  const item = itemId !== undefined ? getInboxItem(itemId) : undefined;
  const status = inboxStatus(item);
  if (itemId !== undefined && status !== "pending") {
    return { ok: false, error: `${inboxResultLabel[status]}，请返回待确认箱。` };
  }
  const today = todayKey(item?.createdAt);
  const subjectNames = listSubjects().map(({ id, name }) => ({ id, name }));
  const rules = parseGroupMessage(text, { subjects: subjectNames, today });
  let parsed = rules;
  let engine: "ai" | "rules" = "rules";
  let note: string | undefined;
  if (isAiConfigured()) {
    try {
      const ai = await structureGroupMessageWithAi(text, { subjects: subjectNames, today });
      parsed = {
        ...ai,
        subjectId: ai.subjectId ?? rules.subjectId,
        date: ai.date ?? rules.date,
        startTime: ai.startTime ?? rules.startTime,
      };
      engine = "ai";
    } catch (error) {
      console.error("[ai] group message failed, falling back to rules", error);
      note = "大模型暂时不可用，已按规则识别，请仔细检查";
    }
  }

  const candidates = parsed.subjectId ? lessonCandidates(parsed.subjectId, parsed.date ?? today) : [];
  const suggestedLessonId = suggestLesson(candidates, {
    kind: parsed.kind ?? "notes",
    date: parsed.date,
    startTime: parsed.startTime,
    today,
  });
  return { ok: true, parsed, engine, note, candidates, suggestedLessonId };
}

export async function lessonCandidatesAction(subjectId: number, date: string): Promise<ImportCandidate[]> {
  await requireAdmin();
  if (!Number.isInteger(subjectId) || !isDateString(date)) return [];
  return lessonCandidates(subjectId, date);
}

export async function applyGroupMessageAction(input: z.input<typeof reviewSchema>): Promise<ApplyResult> {
  await requireAdmin();
  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "有几项需要修改，请看标红的地方。", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const data = parsed.data;
  const result = applyFeedback(data);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
