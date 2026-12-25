import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { availability } from "@/lib/db/schema";
import { getSubjectById, logActivity } from "@/lib/queries";
import { isTimeString, toMinutes, weekdayNameFromIso } from "@/lib/time";

export const windowSchema = z
  .object({
    weekday: z.coerce.number().int().min(1).max(7),
    startTime: z.string().refine(isTimeString, "请填写开始时间"),
    endTime: z.string().refine(isTimeString, "请填写结束时间"),
  })
  .refine((data) => toMinutes(data.endTime) - toMinutes(data.startTime) >= 30, {
    path: ["endTime"],
    message: "结束时间至少要比开始晚 30 分钟",
  });

export type WindowResult = { ok?: boolean; error?: string };

function ownerWhere(subjectId: number | null) {
  return subjectId === null
    ? and(eq(availability.ownerType, "student"), isNull(availability.subjectId))
    : and(eq(availability.ownerType, "subject"), eq(availability.subjectId, subjectId));
}

export function addWindow(subjectId: number | null, formData: FormData, actor = "工作人员"): WindowResult {
  const parsed = windowSchema.safeParse({
    weekday: formData.get("weekday"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "时间格式不对" };
  const { weekday, startTime, endTime } = parsed.data;
  const ownerType = subjectId === null ? "student" : "subject";
  return getDb().transaction((tx) => {
    if (subjectId !== null && !getSubjectById(subjectId)) return { error: "科目不存在" };
    const existing = tx.select().from(availability)
      .where(and(ownerWhere(subjectId), eq(availability.weekday, weekday)))
      .all();
    const clash = existing.find((row) => row.startTime < endTime && startTime < row.endTime);
    if (clash) {
      return { error: `${weekdayNameFromIso(weekday)}已有 ${clash.startTime}–${clash.endTime}，时间段不能重叠` };
    }
    tx.insert(availability).values({ ownerType, subjectId, weekday, startTime, endTime }).run();
    logActivity({
      action: "availability.add",
      entityType: ownerType,
      entityId: subjectId ?? "student",
      summary: `添加可上课时间：${weekdayNameFromIso(weekday)} ${startTime}–${endTime}`,
      actor,
    });
    return { ok: true };
  }, { behavior: "immediate" });
}

export function removeWindow(id: number, subjectId: number | null, actor = "工作人员"): WindowResult {
  if (!z.number().int().positive().safeParse(id).success) return { error: "时段不正确" };
  return getDb().transaction((tx) => {
    const row = tx.delete(availability).where(and(eq(availability.id, id), ownerWhere(subjectId))).returning().get();
    if (!row) return { error: "时段已变化，请刷新后再试" };
    logActivity({
      action: "availability.remove",
      entityType: row.ownerType,
      entityId: subjectId ?? "student",
      summary: `删除可上课时间：${weekdayNameFromIso(row.weekday)} ${row.startTime}–${row.endTime}`,
      actor,
    });
    return { ok: true };
  }, { behavior: "immediate" });
}
