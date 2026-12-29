import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, STUDENT_ID } from "@/lib/db";
import { materialSets } from "@/lib/db/schema";
import { type HistoryBatch } from "@/lib/history";
import { getStudent, listSubjects } from "@/lib/queries";
import { createMaterialSet } from "@/lib/services/materials";

export class HistoryConflict extends Error {}

/** 一节课一册；原有反馈有差异时整批回滚，不丢弃新反馈或覆盖旧反馈。 */
export function archiveHistory({ owner, subjectId, rows }: HistoryBatch, actor = "工作人员") {
  return getDb().transaction(tx => {
    if (getStudent(tx).name !== owner) throw new HistoryConflict("当前档案的学生称呼有变化，请刷新后重新核对。");
    if (!listSubjects(tx).some(item => item.id === subjectId)) throw new HistoryConflict("找不到所选科目，请刷新后重试。");
    return rows.map(({ date, topic, note }) => {
      const title = date + " · " + topic;
      const existing = tx.select({ id: materialSets.id, note: materialSets.note })
        .from(materialSets)
        .where(and(
          eq(materialSets.studentId, STUDENT_ID), eq(materialSets.subjectId, subjectId),
          eq(materialSets.category, "notes"), eq(materialSets.title, title), isNull(materialSets.deletedAt),
        )).limit(2).all();
      if (existing.length > 1 || (existing[0] && existing[0].note !== note)) {
        throw new HistoryConflict(`「${title}」有同名资料册或不同的反馈，请修改主题区分，或移除这一节。本批尚未写入。`);
      }
      const { id } = existing[0] ?? createMaterialSet({ subjectId, category: "notes", title, note }, { actor });
      return { id, title, created: !existing.length };
    });
  }, { behavior: "immediate" });
}
