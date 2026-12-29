import "server-only";
import { and, desc, asc, eq, gte, lte, isNull, inArray, or } from "drizzle-orm";
import { getDb, STUDENT_ID } from "@/lib/db";
import {
  assessments,
  followUps,
  examPapers,
  groupEntries,
  lessons,
  materialSets,
  subjects,
  reviews,
  courseware,
} from "@/lib/db/schema";
import { examSchema } from "@/lib/exam";
import { markPaper } from "@/lib/assessment";
import { todayKey, isDateString } from "@/lib/time";
import { deckSchema } from "@/lib/courseware";

const active = and(eq(assessments.studentId, STUDENT_ID), isNull(assessments.deletedAt));
export function getAssessment(id: number) {
  return getDb()
    .select()
    .from(assessments)
    .where(and(active, eq(assessments.id, id)))
    .get();
}
export function listExamAttempts(examId: number) {
  return getDb()
    .select()
    .from(assessments)
    .where(and(active, eq(assessments.examId, examId)))
    .orderBy(desc(assessments.date), desc(assessments.id))
    .all();
}
export function listFollowUps(subjectId?: number) {
  return getDb()
    .select()
    .from(followUps)
    .where(and(eq(followUps.studentId, STUDENT_ID), subjectId ? eq(followUps.subjectId, subjectId) : undefined))
    .orderBy(asc(followUps.due), desc(followUps.id))
    .all();
}
export function getFollowUp(id: number) {
  return getDb()
    .select()
    .from(followUps)
    .where(and(eq(followUps.studentId, STUDENT_ID), eq(followUps.id, id)))
    .get();
}
export function listAssessments(start: string, end: string) {
  const db = getDb();
  const rows = db
    .select()
    .from(assessments)
    .where(and(active, gte(assessments.date, start), lte(assessments.date, end)))
    .orderBy(desc(assessments.date), desc(assessments.id))
    .all();
  const ids = Array.from(new Set(rows.map((a) => a.examId).filter(Boolean)));
  const papers = ids.length
    ? db
        .select()
        .from(examPapers)
        .where(and(eq(examPapers.studentId, STUDENT_ID), inArray(examPapers.id, ids)))
        .all()
    : [];
  const lookup = new Map(papers.map((p) => [p.id, examSchema.parse(JSON.parse(p.paper))]));
  return rows.flatMap((a) => {
    const paper = lookup.get(a.examId);
    if (a.examId && !paper) return [];
    const marks = paper ? markPaper(paper, JSON.parse(a.scores)) : [];
    return [{ ...a, marks }];
  });
}

/** 仅取教学记录和明确登记的复测。不返回完整原消息、课件答案或文件正文。 */
export function listStudySources(start: string, end: string) {
  const db = getDb();
  const done = db
    .select({
      id: lessons.id,
      subjectId: lessons.subjectId,
      date: lessons.date,
      topic: lessons.topic,
      summary: lessons.summaryMd,
      homework: lessons.homework,
    })
    .from(lessons)
    .where(
      and(
        eq(lessons.studentId, STUDENT_ID),
        isNull(lessons.deletedAt),
        eq(lessons.status, "done"),
        gte(lessons.date, start),
        lte(lessons.date, end),
      ),
    )
    .all();
  // 历史补录以标题中的授课日归档，不能按上传日期归到今天。
  const materials = db
    .select({
      id: materialSets.id,
      subjectId: materialSets.subjectId,
      title: materialSets.title,
      note: materialSets.note,
      createdAt: materialSets.createdAt,
      category: materialSets.category,
    })
    .from(materialSets)
    .where(and(eq(materialSets.studentId, STUDENT_ID), isNull(materialSets.deletedAt)))
    .all()
    .flatMap((m) => {
      const day = m.title.match(/^(\d{4}-\d{2}-\d{2}) · /)?.[1];
      const date = day && isDateString(day) ? day : todayKey(m.createdAt);
      return date >= start && date <= end ? [{ ...m, date }] : [];
    });
  const group = db
    .select({
      id: groupEntries.id,
      subject: groupEntries.subject,
      date: groupEntries.day,
      kind: groupEntries.kind,
      text: groupEntries.text,
    })
    .from(groupEntries)
    .where(
      and(
        eq(groupEntries.cancelledBy, 0),
        inArray(groupEntries.kind, ["assignment", "feedback"]),
        gte(groupEntries.day, start),
        lte(groupEntries.day, end),
      ),
    )
    .all();
  const revisits = db
    .select({
      review: {
        id: reviews.id,
        deckId: reviews.deckId,
        page: reviews.page,
        date: reviews.date,
        correct: reviews.correct,
      },
      subjectId: lessons.subjectId,
      pages: courseware.pages,
      title: courseware.title,
    })
    .from(reviews)
    .innerJoin(courseware, eq(courseware.id, reviews.deckId))
    .leftJoin(lessons, eq(lessons.id, courseware.lessonId))
    .where(
      and(
        eq(courseware.published, true),
        or(eq(courseware.lessonId, 0), and(eq(lessons.studentId, STUDENT_ID), isNull(lessons.deletedAt))),
        gte(reviews.date, start),
        lte(reviews.date, end),
      ),
    )
    .all()
    .flatMap((r) => {
      const page = deckSchema.parse({ title: r.title, pages: JSON.parse(r.pages) }).pages[r.review.page];
      return page?.answer ? [{ ...r.review, heading: page.heading, subjectId: r.subjectId ?? 0 }] : [];
    });
  return { done, materials, group, revisits, assessments: listAssessments(start, end) };
}

/** 跟进引用仅接受本站真实、有效、同科的来源。 */
export function evidenceSubject(source: string): number | undefined {
  const db = getDb(),
    id = Number(source.slice(1));
  switch (source[0]) {
    case "A":
      return getAssessment(id)?.subjectId;
    case "L":
      return db
        .select({ sid: lessons.subjectId })
        .from(lessons)
        .where(
          and(
            eq(lessons.id, id),
            eq(lessons.studentId, STUDENT_ID),
            eq(lessons.status, "done"),
            isNull(lessons.deletedAt),
          ),
        )
        .get()?.sid;
    case "M":
      return db
        .select({ sid: materialSets.subjectId })
        .from(materialSets)
        .where(
          and(eq(materialSets.id, id), eq(materialSets.studentId, STUDENT_ID), isNull(materialSets.deletedAt)),
        )
        .get()?.sid;
    case "G":
      return db
        .select({ sid: subjects.id })
        .from(groupEntries)
        .innerJoin(subjects, eq(groupEntries.subject, subjects.name))
        .where(
          and(
            eq(groupEntries.id, id),
            eq(groupEntries.cancelledBy, 0),
            eq(subjects.studentId, STUDENT_ID),
            inArray(groupEntries.kind, ["feedback", "assignment"]),
          ),
        )
        .get()?.sid;
    case "R":
      return db
        .select({ sid: lessons.subjectId })
        .from(reviews)
        .innerJoin(courseware, eq(courseware.id, reviews.deckId))
        .innerJoin(lessons, eq(lessons.id, courseware.lessonId))
        .where(
          and(
            eq(reviews.id, id),
            eq(courseware.published, true),
            eq(lessons.studentId, STUDENT_ID),
            isNull(lessons.deletedAt),
          ),
        )
        .get()?.sid;
  }
}
