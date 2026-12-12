import "server-only";
import { eq } from "drizzle-orm";
import type { ApplyInput, ApplyResult } from "@/lib/feedback";
import { STUDENT_ID, getDb } from "@/lib/db";
import { lessons, subjects } from "@/lib/db/schema";
import type { GroupMessageKind } from "@/lib/group-message";
import { getInboxItem, getLesson, getSubjectById, logActivity } from "@/lib/queries";
import { formatMonthDay } from "@/lib/time";
import { closeItem } from "./inbox";
import { findOverlap } from "./lessons";

function kindLabel(kind: GroupMessageKind): string {
  switch (kind) {
    case "plan":
      return "课前计划";
    case "notes":
      return "课后纪要";
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

export function applyFeedback(data: ApplyInput): ApplyResult {
  return getDb().transaction((): ApplyResult => {
    const item = data.itemId ? getInboxItem(data.itemId) : undefined;
    if (data.itemId && (!item || item.handled)) return { ok: false, error: "该消息已处理或不存在。" };
    const subject = getSubjectById(data.subjectId);
    if (!subject) return { ok: false, error: "科目不存在，请刷新页面" };

    const content =
      data.kind === "plan"
        ? { planMd: data.planMd, planPrep: data.planPrep }
        : { summaryMd: data.summary, homework: data.homework, prep: data.prep, status: "done" as const, source: item?.kind === "meeting" ? "meeting" as const : "wechat" as const };
    const empty = data.kind === "plan" ? !data.planMd && !data.planPrep : !data.summary && !data.homework && !data.prep;
    if (empty) return { ok: false, error: `${kindLabel(data.kind)}是空的，请检查一下内容` };

    const db = getDb();
    let lessonId = data.lessonId;
    let date = data.date;
    if (lessonId !== null) {
      const existing = getLesson(lessonId);
      if (!existing) return { ok: false, error: "这节课不存在，可能已被删除，请重新选择" };
      if (existing.lesson.subjectId !== data.subjectId) return { ok: false, error: "选中的课和科目对不上，请重新选择" };
      if (existing.lesson.status === "cancelled") return { ok: false, error: "课程已取消，请重新选课。" };
      date = existing.lesson.date;
      db.update(lessons)
        .set({ ...content, ...(data.topic ? { topic: data.topic } : {}) })
        .where(eq(lessons.id, lessonId))
        .run();
    } else {
      const overlap = findOverlap(date, data.startTime, data.endTime);
      if (overlap) return { ok: false, error: "时间与已有课程冲突，请核对时间或选择已有课程。" };
      lessonId = db
        .insert(lessons)
        .values({
          studentId: STUDENT_ID,
          subjectId: data.subjectId,
          date: data.date,
          startTime: data.startTime,
          endTime: data.endTime,
          topic: data.topic,
          ...content,
        })
        .returning({ id: lessons.id })
        .get().id;
    }

    const teacherChanged = Boolean(data.teacherName) && data.teacherName !== subject.teacherName;
    if (teacherChanged) {
      db.update(subjects).set({ teacherName: data.teacherName }).where(eq(subjects.id, subject.id)).run();
    }
    logActivity({
      action: data.kind === "plan" ? "lesson.plan" : "lesson.notes",
      entityType: "lesson",
      entityId: lessonId,
      summary: `导入反馈：${subject.name} ${formatMonthDay(date)}${kindLabel(data.kind)}${
        teacherChanged ? `，老师改为${data.teacherName}` : ""
      }`,
    });
    if (item) closeItem(item.id, lessonId);
    return { ok: true, lessonId, message: `已写入${subject.name} ${formatMonthDay(date)}的${kindLabel(data.kind)}` };
  });
}
