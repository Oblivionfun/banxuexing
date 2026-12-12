import "server-only";
import { and, eq } from "drizzle-orm";
import { draftCourseware } from "@/lib/ai";
import type { Deck } from "@/lib/courseware";
import { getDb } from "@/lib/db";
import { courseware } from "@/lib/db/schema";
import { classroomConfig } from "@/lib/env";
import { ClassroomError, readClassroom, submitClassroom } from "@/lib/openmaic";
import { getLesson, getCourseware, logActivity } from "@/lib/queries";
import { createRateLimiter } from "@/lib/rate-limit";

const limiter = createRateLimiter({ maxFailures: 6, windowMs: 60_000, lockMs: 60_000 });
function takeSlot(key: string) {
  if (!limiter.check(key).allowed) throw new ClassroomError("请求较多，请一分钟后再试。");
  limiter.fail(key);
}

export function generateDraft(source: string) {
  takeSlot("draft");
  return draftCourseware(source);
}

export function saveDeck(deck: Deck, lessonId: number) {
  if (lessonId && !getLesson(lessonId)) return;
  return getDb().transaction((tx) => {
    const { id } = tx.insert(courseware).values({ title: deck.title, lessonId, pages: JSON.stringify(deck.pages) })
      .returning({ id: courseware.id }).get();
    logActivity({ entityType: "courseware", entityId: id, action: "create", summary: "已核对并保存课件" });
    return id;
  });
}

export function publishDeck(id: number, published: boolean) {
  getDb().transaction((tx) => {
    const result = tx.update(courseware).set({ published })
      .where(and(eq(courseware.id, id), eq(courseware.published, !published))).run();
    if (result.changes) logActivity({ entityType: "courseware", entityId: id, action: "update",
      summary: published ? "课件已发布到资料页" : "已从资料页撤回课件" });
  });
}

// 单实例内阻止双击重复提交。已取得的任务号随确认版保存，刷新后仍可查询。
const submitting = new Set<number>();
export async function classroom(id: number, submit: boolean) {
  const config = classroomConfig();
  const row = getCourseware(id, true);
  if (!config || !row) throw new ClassroomError("请检查访问码和已保存的课件。");
  if (row.jobId) {
    const [mode, jobId] = row.jobId.split(":");
    if (mode !== config.mode) throw new ClassroomError("该任务由另一套课堂服务生成，请恢复原配置查询。");
    return readClassroom(config, jobId);
  }
  if (!submit || submitting.has(id)) throw new ClassroomError("尚未取得任务编号，请稍后刷新。");
  takeSlot("classroom");
  submitting.add(id);
  try {
    const jobId = await submitClassroom(config, row.deck);
    getDb().transaction((tx) => {
      tx.update(courseware).set({ jobId: config.mode + ":" + jobId }).where(eq(courseware.id, id)).run();
      logActivity({ entityType: "courseware", entityId: id, action: "update", summary: "已提交互动课堂生成任务" });
    });
    return { status: "queued" as const, classroomId: "", url: "", warning: "" };
  } finally {
    submitting.delete(id);
  }
}
