import "server-only";
import { eq, like } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { teacherRecord, type TeacherRecord } from "@/lib/teacher-directory";

export const teacherPrefix = "teachers:v1:";

function decodeRow(value: string, key: string) {
  const row = teacherRecord.parse(JSON.parse(value));
  if (teacherPrefix + row.id !== key) throw new Error("老师简历编号不一致");
  return row;
}

/** 教务编辑页读取单份简历，保留原文。 */
export function getTeacherRecord(id: string): TeacherRecord | undefined {
  const row = getDb().select().from(settings).where(eq(settings.key, teacherPrefix + id)).get();
  return row && decodeRow(row.value, row.key);
}

/** 仅供教务管理简历。单个条目损坏时其余老师仍能正常显示。 */
export function listTeacherRecords() {
  const rows = getDb().select().from(settings).where(like(settings.key, teacherPrefix + "%")).all();
  return rows.flatMap(({ value, key }) => {
    try { return [decodeRow(value, key)]; } catch { return []; }
  }).sort((a, b) => b.updated - a.updated);
}

/** 查看端仅返回发布时确认过的快照，过滤掉已删除的科目。 */
export function listPublishedTeachers(subjects: { id: number }[]) {
  const valid = new Set(subjects.map(s => s.id));
  return listTeacherRecords().flatMap(({ id, published }) => {
    if (!published) return [];
    const ids = published.subjects.filter(subjectId => valid.has(subjectId));
    return ids.length ? [{ id, ...published, subjects: ids }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name, "zh-CN") || a.id.localeCompare(b.id));
}
