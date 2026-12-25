import { z } from "zod";
import { addDays, isDateString } from "@/lib/time";
import { parseTeacherProfile, visibleProfile } from "@/lib/teacher-profile";

export const reviewSchema = z.object({
  deckId: z.coerce.number().int().positive(),
  page: z.coerce.number().int().nonnegative().max(11),
  date: z.string().refine(isDateString),
  correct: z.enum(["yes", "no"]).transform(v => v === "yes"),
  note: z.string().trim().max(300),
  confirm: z.literal("yes"),
});

export function period(end: string) {
  const start = addDays(end, -20);
  return { start, end, includes: (date: string) => date >= start && date <= end };
}

// 方案只收录教学相关字段，地址、联系方式和未归类自由文本不随 PDF 分发。
export function teacherExcerpt(profile: string) {
  return visibleProfile(parseTeacherProfile(profile)).sections.flatMap(section => section.groups)
    .flatMap(group => group.items).filter(item => ["院校", "专业", "教学风格", "辅导科目", "可辅导年级"].includes(item.label))
    .map(item => item.label + "　" + item.value).join("\n");
}

export function latestReviews<T extends { deckId: number; page: number; date: string; id: number }>(rows: T[]) {
  const map = new Map<string, T>();
  for (const row of rows) {
    const key = row.deckId + "-" + row.page;
    const old = map.get(key);
    if (!old || old.date < row.date || (old.date === row.date && old.id < row.id)) map.set(key, row);
  }
  return map;
}

export function practiceToReview<T extends { page: number; correct?: boolean; date?: string }>(rows: T[]) {
  return rows.filter(row => row.page >= 0 && !row.correct)
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .slice(0, 4);
}
