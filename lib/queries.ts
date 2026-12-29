import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { STUDENT_ID, getDb, readDbSnapshot, type Db } from "@/lib/db";
import {
  activity,
  examPapers,
  groupEntries,
  groupSources,
  courseware,
  inbox,
  reviews,
  availability,
  demoRequests,
  files,
  lessons,
  materialSets,
  settings,
  students,
  subjects,
  type Activity,
  type Availability,
  type FileRow,
  type Lesson,
  type MaterialSet,
  type Student,
  type Subject,
} from "@/lib/db/schema";
import { deckSchema } from "@/lib/courseware";
import { examSchema, studentPaper } from "@/lib/exam";
import { latestReviews, teacherExcerpt, period } from "@/lib/study";
import { addDays, nowTimeKey } from "@/lib/time";

export type SubjectRef = Pick<Subject, "id" | "name" | "slug" | "hue" | "teacherName">;
export type LessonWithSubject = Lesson & { subject: SubjectRef };
export type SubjectWithStats = Subject & {
  materialCount: number;
  doneCount: number;
  lastLessonDate: string | null;
  nextLessonDate: string | null;
};
export type MaterialSetSummary = MaterialSet & {
  subject: SubjectRef;
  fileCount: number;
  coverFileId: string | null;
  /** 第一个文件的类型；没有照片封面时用来标注"PDF"等 */
  primaryKind: FileRow["kind"] | null;
};

const subjectRef = {
  id: subjects.id,
  name: subjects.name,
  slug: subjects.slug,
  hue: subjects.hue,
  teacherName: subjects.teacherName,
};

export function getStudent(db: Db = getDb()): Student {
  const row = db.select().from(students).where(eq(students.id, STUDENT_ID)).get();
  if (!row) throw new Error("学生资料缺失");
  return row;
}

export function getSetting(key: string, db: Db = getDb()): string | undefined {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

export function deleteSetting(key: string): void {
  getDb().delete(settings).where(eq(settings.key, key)).run();
}

export function listSubjects(db: Db = getDb()): Subject[] {
  return db
    .select()
    .from(subjects)
    .where(eq(subjects.studentId, STUDENT_ID))
    .orderBy(asc(subjects.sortOrder), asc(subjects.id))
    .all();
}

export function getSubjectBySlug(slug: string): Subject | undefined {
  return getDb()
    .select()
    .from(subjects)
    .where(and(eq(subjects.studentId, STUDENT_ID), eq(subjects.slug, slug)))
    .get();
}

export function getSubjectById(id: number): Subject | undefined {
  return getDb().select().from(subjects).where(eq(subjects.id, id)).get();
}

export function listSubjectsWithStats(today: string, now = nowTimeKey()): SubjectWithStats[] {
  const db = getDb();
  const materialCounts = db
    .select({ subjectId: materialSets.subjectId, count: sql<number>`count(*)` })
    .from(materialSets)
    .where(isNull(materialSets.deletedAt))
    .groupBy(materialSets.subjectId)
    .all();
  const lessonStats = db
    .select({
      subjectId: lessons.subjectId,
      doneCount: sql<number>`sum(case when ${lessons.status} = 'done' then 1 else 0 end)`,
      lastDate: sql<
        string | null
      >`max(case when ${lessons.status} = 'done' then ${lessons.date} end)`,
      nextDate: sql<
        string | null
      >`min(case when ${lessons.status} = 'planned' and (${lessons.date} > ${today} or (${lessons.date} = ${today} and ${lessons.endTime} > ${now})) then ${lessons.date} end)`,
    })
    .from(lessons)
    .where(isNull(lessons.deletedAt))
    .groupBy(lessons.subjectId)
    .all();

  return listSubjects().map((subject) => {
    const stats = lessonStats.find((row) => row.subjectId === subject.id);
    return {
      ...subject,
      materialCount: materialCounts.find((row) => row.subjectId === subject.id)?.count ?? 0,
      doneCount: stats?.doneCount ?? 0,
      lastLessonDate: stats?.lastDate ?? null,
      nextLessonDate: stats?.nextDate ?? null,
    };
  });
}

function lessonRows(where: ReturnType<typeof and>, order: "asc" | "desc" = "asc", db: Db = getDb(), limit?: number) {
  const query = db
    .select({ lesson: lessons, subject: subjectRef })
    .from(lessons)
    .innerJoin(subjects, eq(lessons.subjectId, subjects.id))
    .where(where)
    .orderBy(
      order === "asc" ? asc(lessons.date) : desc(lessons.date),
      order === "asc" ? asc(lessons.startTime) : desc(lessons.startTime),
    );
  const rows = limit === undefined ? query.all() : query.limit(limit).all();
  return rows.map(({ lesson, subject }) => ({ ...lesson, subject }));
}

export function listLessonsBetween(start: string, end: string): LessonWithSubject[] {
  return lessonRows(
    and(isNull(lessons.deletedAt), gte(lessons.date, start), lte(lessons.date, end)),
  );
}

export function listLessonsForSubject(subjectId: number): LessonWithSubject[] {
  return lessonRows(and(isNull(lessons.deletedAt), eq(lessons.subjectId, subjectId)), "desc");
}

/** 导入群消息时，列出这个科目在某天前后两周的课供选择。 */
export function listLessonsAround(subjectId: number, date: string, days = 14): LessonWithSubject[] {
  return lessonRows(
    and(
      isNull(lessons.deletedAt),
      eq(lessons.subjectId, subjectId),
      gte(lessons.date, addDays(date, -days)),
      lte(lessons.date, addDays(date, days)),
    ),
  );
}

/** 历史待办不受选课列表 300 条上限的影响。 */
export function listPastLessons(today: string) {
  return lessonRows(and(isNull(lessons.deletedAt), lte(lessons.date, today), ne(lessons.status, "cancelled")), "desc");
}

export function listAllLessons(limit = 300): LessonWithSubject[] {
  return lessonRows(and(isNull(lessons.deletedAt)), "desc").slice(0, limit);
}

/** 陪伴方案读取已保存的资料、课表和课堂附件目录。 */
export function getCompanionReportSource(end?: string) {
  return readDbSnapshot((db) => {
    const range = end ? period(end) : null;
    const { name, grade, intro } = getStudent(db);
    const attachments = db
      .select({ lessonId: files.lessonId, name: files.originalName })
      .from(files)
      .innerJoin(lessons, eq(files.lessonId, lessons.id))
      .where(and(eq(lessons.studentId, STUDENT_ID), isNull(lessons.deletedAt), isNull(files.deletedAt)))
      .orderBy(asc(files.sortOrder), asc(files.createdAt), asc(files.id))
      .all();
    const namesByLesson = new Map<number, string[]>();
    for (const { lessonId, name: filename } of attachments) {
      if (lessonId === null) continue;
      const names = namesByLesson.get(lessonId) ?? [];
      names.push(filename);
      namesByLesson.set(lessonId, names);
    }
    return {
      practice: listPractice(db, end).filter(row => row.page >= 0 && (!range ||
        (row.date ? range.includes(row.date) : row.lessonDate && range.includes(row.lessonDate)))),
      student: { name, grade, intro },
      profile: getSetting("report_profile", db) ?? "",
      plan: getSetting("report_plan", db) ?? "",
      subjects: listSubjects(db).map(({ name, teacherName, planMd, teacherProfile }) => ({ name, teacherName, planMd, bio: teacherExcerpt(teacherProfile) })),
      lessons: lessonRows(and(eq(lessons.studentId, STUDENT_ID), isNull(lessons.deletedAt),
        range ? and(gte(lessons.date, range.start), lte(lessons.date, range.end), eq(lessons.status, "done")) : undefined), "asc", db).map(
        ({ id, date, startTime, endTime, status, topic, summaryMd, homework, prep, planMd, planPrep, subject }) => ({
          id, date, startTime, endTime, status, topic, summaryMd, homework, prep, planMd, planPrep,
          subject: subject.name, teacher: subject.teacherName, attachments: namesByLesson.get(id) ?? [],
        }),
      ),
    };
  });
}

const notesWritten = or(
  ne(lessons.summaryMd, ""),
  ne(lessons.homework, ""),
  ne(lessons.prep, ""),
);

/** 按顺序每个科目只留第一条。 */
function firstPerSubject<T extends { subjectId: number }>(rows: T[]): T[] {
  const seen = new Set<number>();
  return rows.filter((row) => {
    if (seen.has(row.subjectId)) return false;
    seen.add(row.subjectId);
    return true;
  });
}

/** 正在上课或尚未开始的最近一节，跨周查找。 */
export function nextPlannedLesson(today: string, now: string): LessonWithSubject | undefined {
  const [row] = lessonRows(and(isNull(lessons.deletedAt), eq(lessons.status, "planned"),
    or(gt(lessons.date, today), and(eq(lessons.date, today), gt(lessons.endTime, now)))), "asc", getDb(), 1);
  return row;
}

/** 空回顾提供跳到最近已上课日期的入口，不自动改变统计范围。 */
export function latestCompletedDate(today: string) {
  return getDb().select({ date: lessons.date }).from(lessons)
    .where(and(isNull(lessons.deletedAt), eq(lessons.status, "done"), lte(lessons.date, today)))
    .orderBy(desc(lessons.date)).limit(1).get()?.date;
}

/** 首页最近纪要，传入科目时可定位同科上一次反馈。 */
export function listRecentNotes(through: string, limit = 6, subjectId?: number): LessonWithSubject[] {
  return lessonRows(and(isNull(lessons.deletedAt), eq(lessons.status, "done"), lte(lessons.date, through),
    subjectId === undefined ? undefined : eq(lessons.subjectId, subjectId), notesWritten), "desc", getDb(), limit);
}

/** 最近两周每个科目最新一次的作业和下节准备。 */
export function listRecentAssignments(today: string, days = 14): LessonWithSubject[] {
  return firstPerSubject(
    lessonRows(
      and(
        isNull(lessons.deletedAt),
        eq(lessons.status, "done"),
        gte(lessons.date, addDays(today, 1 - days)),
        lte(lessons.date, today),
        or(ne(lessons.homework, ""), ne(lessons.prep, "")),
      ),
      "desc",
    ),
  );
}

/** 接下来一周每个科目最近一节有"课前准备"的课。 */
export function listUpcomingPlanPrep(today: string, now: string, days = 7): LessonWithSubject[] {
  return firstPerSubject(
    lessonRows(
      and(
        isNull(lessons.deletedAt),
        eq(lessons.status, "planned"),
        or(gt(lessons.date, today), and(eq(lessons.date, today), gt(lessons.startTime, now))),
        lte(lessons.date, addDays(today, days)),
        ne(lessons.planPrep, ""),
      ),
    ),
  );
}

export function getLesson(
  id: number,
  { includeDeleted = false }: { includeDeleted?: boolean } = {},
): { lesson: LessonWithSubject; files: FileRow[] } | undefined {
  const [lesson] = lessonRows(
    includeDeleted ? and(eq(lessons.id, id)) : and(eq(lessons.id, id), isNull(lessons.deletedAt)),
  );
  if (!lesson) return undefined;
  const attached = getDb()
    .select()
    .from(files)
    .where(and(eq(files.lessonId, id), isNull(files.deletedAt)))
    .orderBy(asc(files.sortOrder), asc(files.createdAt))
    .all();
  return { lesson, files: attached };
}

/** 资料列表共用批量读取，排除已删除的册和文件。 */
function setsWithFiles(subjectId?: number) {
  const db = getDb();
  const sets = db
    .select({ set: materialSets, subject: subjectRef })
    .from(materialSets)
    .innerJoin(subjects, eq(materialSets.subjectId, subjects.id))
    .where(
      subjectId === undefined
        ? isNull(materialSets.deletedAt)
        : and(isNull(materialSets.deletedAt), eq(materialSets.subjectId, subjectId)),
    )
    .orderBy(desc(materialSets.createdAt))
    .all();
  if (sets.length === 0) return [];

  const ids = sets.map(({ set }) => set.id);
  const setFiles = db
    .select({ id: files.id, setId: files.setId, kind: files.kind, originalName: files.originalName, createdAt: files.createdAt })
    .from(files)
    .where(and(inArray(files.setId, ids), isNull(files.deletedAt)))
    .orderBy(asc(files.sortOrder), asc(files.createdAt))
    .all();

  const grouped = new Map<number, typeof setFiles>();
  for (const file of setFiles) {
    if (file.setId == null) continue;
    const own = grouped.get(file.setId) ?? [];
    own.push(file);
    grouped.set(file.setId, own);
  }
  return sets.map(({ set, subject }) => ({ set, subject, own: grouped.get(set.id) ?? [] }));
}

/** 检索只传资料册和原文件名等可见字段，按最新修改或上传排序。 */
export function materialIndex() {
  return setsWithFiles().map(({ set, subject, own }) => ({
    id: set.id, title: set.title, category: set.category, subjectId: subject.id,
    updated: own.reduce((latest, file) => Math.max(latest, file.createdAt.getTime()), set.updatedAt.getTime()),
    files: own.map(({ id, kind, originalName }) => ({ id, kind, name: originalName })),
  })).sort((a, b) => b.updated - a.updated || b.id - a.id);
}

export function listMaterialSets(subjectId?: number): MaterialSetSummary[] {
  return setsWithFiles(subjectId).map(({ set, subject, own }) => {
    return {
      ...set,
      subject,
      fileCount: own.length,
      coverFileId: own.find((file) => file.kind === "image")?.id ?? null,
      primaryKind: own[0]?.kind ?? null,
    };
  });
}

export function getMaterialSet(
  id: number,
  { includeDeleted = false }: { includeDeleted?: boolean } = {},
): { set: MaterialSet; subject: Subject; files: FileRow[] } | undefined {
  const db = getDb();
  const row = db
    .select({ set: materialSets, subject: subjects })
    .from(materialSets)
    .innerJoin(subjects, eq(materialSets.subjectId, subjects.id))
    .where(
      includeDeleted
        ? eq(materialSets.id, id)
        : and(eq(materialSets.id, id), isNull(materialSets.deletedAt)),
    )
    .get();
  if (!row) return undefined;
  const setFiles = db
    .select()
    .from(files)
    .where(and(eq(files.setId, id), isNull(files.deletedAt)))
    .orderBy(asc(files.sortOrder), asc(files.createdAt))
    .all();
  return { ...row, files: setFiles };
}

export function getFile(id: string): FileRow | undefined {
  return getDb().select().from(files).where(eq(files.id, id)).get();
}

export function nextFileSortOrder(target: { setId?: number; lessonId?: number }): number {
  const where =
    target.setId !== undefined ? eq(files.setId, target.setId) : eq(files.lessonId, target.lessonId ?? -1);
  const row = getDb()
    .select({ max: sql<number | null>`max(${files.sortOrder})` })
    .from(files)
    .where(where)
    .get();
  return (row?.max ?? -1) + 1;
}

export function listActivity(limit = 20): Activity[] {
  return getDb().select().from(activity).orderBy(desc(activity.at)).limit(limit).all();
}

export function logActivity(entry: {
  action: string;
  entityType: string;
  entityId: string | number;
  summary: string;
  actor?: string;
}): void {
  getDb()
    .insert(activity)
    .values({ ...entry, entityId: String(entry.entityId), actor: entry.actor ?? "工作人员" })
    .run();
}

export function listTrash() {
  const db = getDb();
  const deletedLessons = lessonRows(and(isNotNull(lessons.deletedAt)), "desc");
  const deletedSets = db
    .select({ set: materialSets, subject: subjectRef })
    .from(materialSets)
    .innerJoin(subjects, eq(materialSets.subjectId, subjects.id))
    .where(isNotNull(materialSets.deletedAt))
    .orderBy(desc(materialSets.deletedAt))
    .all()
    .map(({ set, subject }) => ({ ...set, subject }));
  const deletedFiles = db
    .select()
    .from(files)
    .where(isNotNull(files.deletedAt))
    .orderBy(desc(files.deletedAt))
    .all();
  return { lessons: deletedLessons, sets: deletedSets, files: deletedFiles };
}

export function listAvailability(): Availability[] {
  return getDb()
    .select()
    .from(availability)
    .orderBy(asc(availability.weekday), asc(availability.startTime))
    .all();
}

// 工作台只展示待联系数量，联系方式仅在管理端预约列表读取。
export function countPendingRequests() {
  return getDb().select({ total: sql<number>`count(*)` }).from(demoRequests)
    .where(eq(demoRequests.handled, false)).get()?.total ?? 0;
}

// 已联系的预约按需查询，避免首页载入全部历史数据。
export function listDemoRequests(handled: boolean, page: number, limit: number) {
  return getDb().select().from(demoRequests).where(eq(demoRequests.handled, handled))
    .orderBy(desc(demoRequests.id)).limit(limit + 1).offset((page - 1) * limit).all();
}

export function listExams(admin = false) {
  const {id, title, createdAt, access, studentId} = examPapers;
  return getDb().select({id, title, createdAt, access}).from(examPapers)
    .where(and(eq(studentId,STUDENT_ID),admin ? undefined : ne(access,"private")))
    .orderBy(desc(id)).all();
}

export function getExam(id:number, admin=false) {
  if(!Number.isSafeInteger(id)||id<1) return;
  const row=getDb().select().from(examPapers).where(and(eq(examPapers.id,id),eq(examPapers.studentId,STUDENT_ID),
    admin?undefined:ne(examPapers.access,"private"))).get();
  if(!row)return;
  const exam=examSchema.parse(JSON.parse(row.paper));
  const paper=admin?exam:studentPaper(exam,row.access);
  if(!paper)return;
  return {id,access:row.access,createdAt:row.createdAt,paper};
}

/** 资料页仅列已发布课件，管理端可以查看未发布版本。 */
export function listCourseware(admin = false) {
  const { id, title, published, createdAt, lessonId } = courseware;
  return getDb().select({ id, title, published, createdAt, lessonId }).from(courseware)
    .where(admin ? undefined : eq(published, true)).orderBy(desc(id)).all();
}

/** 详情和下载共用发布校验。上游任务编号仅供教务查询。 */
export function getCourseware(id: number, admin = false) {
  if (!Number.isSafeInteger(id) || id < 1) return;
  const row = getDb().select().from(courseware)
    .where(and(eq(courseware.id, id), admin ? undefined : eq(courseware.published, true))).get();
  if (!row) return;
  const deck = deckSchema.parse({ title: row.title, pages: JSON.parse(row.pages) });
  return { id, deck, lessonId: row.lessonId, published: row.published, jobId: admin ? row.jobId : "" };
}

/** 每个已发布题目的最后一次人工复测。无题目的课件保留一条讲解入口。 */
export function listPractice(db: Db = getDb(), through?: string) {
  const rows = db.select({ id: courseware.id, title: courseware.title, pages: courseware.pages,
    lessonId: courseware.lessonId, subjectId: lessons.subjectId, lessonDate: lessons.date })
    .from(courseware).leftJoin(lessons, eq(lessons.id, courseware.lessonId))
    .where(and(eq(courseware.published, true), or(eq(courseware.lessonId, 0), and(isNotNull(lessons.id), isNull(lessons.deletedAt)))))
    .orderBy(desc(courseware.id)).all();
  const last = latestReviews(db.select().from(reviews).where(through ? lte(reviews.date, through) : undefined).all());
  return rows.flatMap(({ id, pages, ...row }) => {
    const questions = deckSchema.parse({ title: row.title, pages: JSON.parse(pages) }).pages
      .flatMap(({ heading, answer }, page) => answer ? [{ page, heading }] : []);
    if (!questions.length) questions.push({ page: -1, heading: "" });
    return questions.map(q => {
      const review = last.get(id + "-" + q.page);
      return { ...row, ...q, deckId: id, date: review?.date, note: review?.note, correct: review?.correct };
    });
  });
}

/** 教务待确认箱，只展示最近 100 条，处理后继续显示后续消息。 */
export function listInbox(handled = false) {
  return getDb().select({ item: inbox, linkedId: lessons.id }).from(inbox)
    .leftJoin(lessons, and(eq(lessons.id, inbox.lessonId), isNull(lessons.deletedAt)))
    .where(eq(inbox.handled, handled)).orderBy(desc(inbox.id)).limit(100).all()
    .map(({ item, linkedId }) => ({ ...item, lessonAvailable: linkedId != null }));
}

/** 工作台待确认总数不受列表分页限制。 */
export function countPendingInbox() {
  return getDb().select({ count: sql<number>`count(*)` }).from(inbox).where(eq(inbox.handled, false)).get()?.count ?? 0;
}

/** 原文只在教务审核时取出。 */
export function getInboxItem(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) return;
  return getDb().select().from(inbox).where(eq(inbox.id, id)).get();
}


const activeAssignment = and(eq(groupEntries.kind, "assignment"), eq(groupEntries.cancelledBy, 0));

/** 查看端只传有效作业，杜绝原文、群信息和内部备注出现在 RSC 数据中。 */
export function listGroupAssignments(limit?: number) {
  const q = getDb().select({
    id: groupEntries.id, kind: groupEntries.kind, subject: groupEntries.subject, day: groupEntries.day,
    text: groupEntries.text, due: groupEntries.due,
  }).from(groupEntries).where(activeAssignment).orderBy(desc(groupEntries.day), asc(groupEntries.id));
  return limit === undefined ? q.all() : q.limit(limit).all();
}

/** 今天页仅显示最近有作业的日期和该日有效项数。 */
export function latestGroupAssignmentDay() {
  return getDb().select({ day: groupEntries.day, count: sql<number>`count(*)` })
    .from(groupEntries).where(activeAssignment).groupBy(groupEntries.day).orderBy(desc(groupEntries.day)).limit(1).get();
}

/** 教务查看最新同步记录，按作业日及同一消息内的顺序展示。 */
export function listGroupEntries(limit = 200) {
  return getDb().select({ id: groupEntries.id, kind: groupEntries.kind, day: groupEntries.day,
    text: groupEntries.text, due: groupEntries.due, subject: groupEntries.subject,
    cancelledBy: groupEntries.cancelledBy, delivery: groupSources.delivery, sourceId: groupSources.id })
    .from(groupEntries).innerJoin(groupSources, eq(groupSources.id, groupEntries.sourceId))
    .orderBy(desc(groupEntries.day), desc(groupSources.id), asc(groupEntries.id)).limit(limit).all();
}

/** 已自动入账的消息数和仍需后台重试的投递数。 */
export function groupSyncCounts() {
  return getDb().select({ total: sql<number>`count(*)`,
    queued: sql<number>`count(case when ${groupSources.delivery} = 'queued' then 1 end)` })
    .from(groupSources).get()!;
}

/** 采集心跳超过两分钟视为离线，和成功读取但没有新文字分开展示。 */
export function groupWorkerStatus() {
  const beat = JSON.parse(getSetting("local_auto_heartbeat") ?? "{}");
  const paused = getSetting("local_auto_paused") === "1";
  const waiting: Record<number, string> = {
    3: "读取器缺少辅助功能权限",
    4: "请检查企微登录状态",
    5: "未匹配到唯一的目标群窗口",
    6: "当前窗口没有可读的聊天文字",
    7: "窗口内容不完整，正在重试",
  };
  const connected = beat.at > 0 && Date.now() - beat.at <= 120000;
  const state = paused ? "已暂停" : !connected ? "后台未连接"
    : beat.state === "active" ? "后台自动读取中" : beat.state === "waiting" ? waiting[beat.reason] ?? "等待读取企微窗口"
    : beat.state === "paused" ? "正在恢复" : "后台未能读取";
  const active = !paused && connected && beat.state === "active";
  return { paused, state, lastOk: Number(beat.lastOk) || 0, lastAdded: Number(beat.lastAdded) || 0,
    trusted: connected && (active || beat.state === "waiting" && beat.reason >= 3)
      ? beat.reason !== 3 : undefined,
    counts: active && Number.isInteger(beat.matchedCount) ? {
      matched: beat.matchedCount, stable: beat.stableCount, added: beat.addedCount,
    } : undefined };
}

/** 师资库查询。查看端只调用 listPublishedTeachers。 */
export { getTeacherRecord, listPublishedTeachers, listTeacherRecords } from "@/lib/teacher-queries";
// 仅由教务的学情中心、备考与成绩登记使用。
export { getAssessment, getFollowUp, listExamAttempts, listFollowUps, listAssessments, listStudySources, evidenceSubject } from "@/lib/insight-queries";
