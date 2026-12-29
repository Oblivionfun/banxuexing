import "server-only";
import { and, eq, isNull, ne } from "drizzle-orm";
import { getDb, STUDENT_ID } from "@/lib/db";
import { assessments, followUps } from "@/lib/db/schema";
import {
  assessmentInput,
  caseInput,
  closeInput,
  markPaper,
  practiceSource,
  focusTopics,
  type AssessmentInput,
  type CaseInput,
  type CloseInput,
} from "@/lib/assessment";
import { vectorFocus } from "@/lib/exam";
import { evidenceSubject, getExam, getAssessment, getFollowUp, listSubjects, logActivity } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { cleanText } from "@/lib/services/exam";

export type Saved = { id: number; error?: never } | { error: string; id?: never };
const conflict = { error: "该记录已更新或不再可用，请刷新页面核对。" };
export function saveAssessment(input: AssessmentInput): Saved {
  const row = assessmentInput.parse(input);
  return getDb().transaction(
    (tx) => {
      const subject = listSubjects(tx).find((s) => s.id === row.subjectId);
      if (!subject) return { error: "请选择当前档案的科目。" };
      const prev = row.id ? getAssessment(row.id) : undefined;
      const examId = row.kind === "exam" ? row.examId : 0;
      if (row.id && (!prev || prev.revision !== row.revision || prev.examId !== examId)) return conflict;
      if (
        prev &&
        prev.subjectId !== subject.id &&
        tx
          .select({ id: followUps.id })
          .from(followUps)
          .where(and(eq(followUps.studentId, STUDENT_ID), eq(followUps.source, "A" + prev.id)))
          .get()
      )
        return { error: "本次测评已关联跟进，不能更换科目。" };
      const exam = examId ? getExam(examId, true) : undefined;
      if (examId && !exam) return conflict;
      if (exam && exam.paper.engine !== "ai" && subject.slug !== "math") return { error: "向量专项请关联数学。" };
      let values;
      if (row.kind === "exam") {
        const paper = exam!.paper;
        if (row.scores.some((s, i) => s > paper.questions[i].points))
          return { error: "有题目得分超过满分，请核对。" };
        const marks = markPaper(paper, row.scores);
        values = {
          title: paper.title,
          earned: marks.reduce((s, m) => s + m.score, 0),
          possible: 100,
          scores: JSON.stringify(row.scores),
        };
      } else {
        values = { title: row.title, earned: row.earned, possible: row.possible, scores: "[]" };
      }
      const same = tx
        .select({ id: assessments.id, subjectId: assessments.subjectId })
        .from(assessments)
        .where(
          and(
            eq(assessments.studentId, STUDENT_ID),
            eq(assessments.examId, examId),
            isNull(assessments.deletedAt),
            prev ? ne(assessments.id, prev.id) : undefined,
            examId ? undefined : eq(assessments.subjectId, subject.id),
            examId ? undefined : eq(assessments.title, values.title),
            examId ? undefined : eq(assessments.date, row.date),
          ),
        )
        .all();
      if (examId && same.some((s) => s.subjectId !== subject.id))
        return { error: "同一份专项卷的测评须关联同一科目。" };
      if (!examId && same.length) return { error: "该科当天已有同名考试，请从原记录更正或填写不同考试名称。" };
      if (
        examId &&
        tx
          .select({ id: assessments.id })
          .from(assessments)
          .where(
            and(
              eq(assessments.studentId, STUDENT_ID),
              eq(assessments.examId, examId),
              eq(assessments.date, row.date),
              eq(assessments.scores, values.scores),
              eq(assessments.note, row.note),
              isNull(assessments.deletedAt),
              prev ? ne(assessments.id, prev.id) : undefined,
            ),
          )
          .get()
      )
        return { error: "当天已记录这组分数，请检查已有记录。" };
      const data = { ...values, subjectId: subject.id, examId, date: row.date, note: row.note };
      const saved = prev
        ? tx
            .update(assessments)
            .set({ ...data, revision: prev.revision + 1 })
            .where(
              and(
                eq(assessments.id, prev.id),
                eq(assessments.studentId, STUDENT_ID),
                eq(assessments.revision, prev.revision),
              ),
            )
            .returning({ id: assessments.id })
            .get()
        : tx
            .insert(assessments)
            .values({ ...data, studentId: STUDENT_ID })
            .returning({ id: assessments.id })
            .get();
      if (!saved) return conflict;
      logActivity({
        action: prev ? "update" : "create",
        entityType: "assessment",
        entityId: saved.id,
        summary: prev ? "已更正测评记录" : "已登记测评结果",
      });
      return saved;
    },
    { behavior: "immediate" },
  );
}

export function saveFollowUp(input: CaseInput): Saved {
  const data = caseInput.parse(input);
  const { id, source, subjectId, observation, action, owner, due, revision } = data;
  return getDb().transaction(
    (tx) => {
      const prev = id ? getFollowUp(id) : undefined;
      if (
        id &&
        (!prev ||
          prev.closedOn ||
          prev.revision !== revision ||
          prev.source !== source ||
          prev.subjectId !== subjectId)
      )
        return conflict;
      if (!listSubjects(tx).some((s) => s.id === subjectId)) return { error: "请选择有效科目。" };
      if (!prev && source && evidenceSubject(source) !== subjectId)
        return { error: "依据已变化或不属于所选科目，请重新选择。" };
      const row = { observation, action, owner, due };
      if (
        !id &&
        tx
          .select({ id: followUps.id })
          .from(followUps)
          .where(
            and(
              eq(followUps.studentId, STUDENT_ID),
              eq(followUps.subjectId, subjectId),
              eq(followUps.closedOn, ""),
              eq(followUps.action, action),
              eq(followUps.owner, owner),
              eq(followUps.due, due),
            ),
          )
          .get()
      )
        return { error: "已有相同跟进事项，请检查待办。" };
      const saved = prev
        ? tx
            .update(followUps)
            .set({ ...row, revision: prev.revision + 1 })
            .where(
              and(
                eq(followUps.id, prev.id),
                eq(followUps.studentId, STUDENT_ID),
                eq(followUps.revision, prev.revision),
              ),
            )
            .returning({ id: followUps.id })
            .get()
        : tx
            .insert(followUps)
            .values({ ...row, subjectId, source, studentId: STUDENT_ID })
            .returning({ id: followUps.id })
            .get();
      if (!saved) return conflict;
      logActivity({
        action: prev ? "update" : "create",
        entityType: "followUp",
        entityId: saved.id,
        summary: prev ? "已调整教务跟进" : "已安排教务跟进",
      });
      return saved;
    },
    { behavior: "immediate" },
  );
}
export function closeFollowUp(input: CloseInput): Saved {
  const { id, revision, outcome } = closeInput.parse(input);
  return getDb().transaction(
    (tx) => {
      const updated = tx
        .update(followUps)
        .set({ closedOn: todayKey(), outcome, revision: revision + 1 })
        .where(
          and(
            eq(followUps.id, id),
            eq(followUps.studentId, STUDENT_ID),
            eq(followUps.closedOn, ""),
            eq(followUps.revision, revision),
          ),
        )
        .run();
      if (!updated.changes) return conflict;
      logActivity({ action: "update", entityType: "followUp", entityId: id, summary: "已记录教务跟进结果" });
      return { id };
    },
    { behavior: "immediate" },
  );
}

/** 从服务端按记录取失分题。内部评语、分数、答案不进入备课或命题框。 */
export function assessmentSource(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) return;
  const attempt = getAssessment(id);
  if (!attempt?.examId) return;
  const subject = listSubjects().find((s) => s.id === attempt.subjectId);
  const exam = getExam(attempt.examId, true);
  if (!subject || !exam) return;
  const marks = markPaper(exam.paper, JSON.parse(attempt.scores));
  const text = cleanText()(practiceSource(marks, exam.paper, subject.name));
  if (!text) return;
  const vector = exam.paper.engine !== "ai";
  const focus = vector ? Array.from(new Set(focusTopics(marks).flatMap((g) => vectorFocus(g.topic)))) : undefined;
  return { text, assets: [], vector, focus };
}
