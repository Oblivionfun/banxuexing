"use server";

import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prepareSource } from "@/lib/courseware";
import { getLesson, getStudent } from "@/lib/queries";

// 仅在教务主动选课时返回这一节的脱敏副本，避免把全部纪要送到浏览器。
export async function readLessonSource(input: unknown) {
  await requireAdmin();
  const id = z.number().int().positive().safeParse(input);
  const row = id.success ? getLesson(id.data) : undefined;
  if (!row) return { error: "课程已删除或不存在，请重新选择。" };
  const { lesson } = row;
  const names = [getStudent().name, lesson.subject.teacherName];
  const source = [lesson.topic, lesson.summaryMd, lesson.planMd, lesson.homework].filter(Boolean).join("\n");
  return {
    lesson: {
      id: lesson.id,
      label: `${lesson.date} · ${lesson.subject.name} ${prepareSource(lesson.topic, names)}`,
    },
    text: prepareSource(source, names),
  };
}
