import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import {
  AVAILABILITY_OWNERS,
  FILE_KINDS,
  LESSON_SOURCES,
  LESSON_STATUSES,
  MATERIAL_CATEGORIES,
} from "@/lib/enums";

export * from "@/lib/enums";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date());

const deletedAt = () => integer("deleted_at", { mode: "timestamp_ms" });

export const students = sqliteTable("students", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  grade: text("grade").notNull().default(""),
  intro: text("intro").notNull().default(""),
  createdAt: createdAt(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const subjects = sqliteTable(
  "subjects",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    hue: integer("hue").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    teacherName: text("teacher_name").notNull().default(""),
    teacherNote: text("teacher_note").notNull().default(""),
    teacherProfile: text("teacher_profile").notNull().default(""),
    planMd: text("plan_md").notNull().default(""),
    planUpdatedAt: integer("plan_updated_at", { mode: "timestamp_ms" }),
    weeklyLessons: integer("weekly_lessons").notNull().default(1),
    lessonMinutes: integer("lesson_minutes").notNull().default(90),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("subjects_student_slug").on(t.studentId, t.slug)],
);

export const lessons = sqliteTable(
  "lessons",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id),
    date: text("date").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    status: text("status", { enum: LESSON_STATUSES }).notNull().default("planned"),
    topic: text("topic").notNull().default(""),
    summaryMd: text("summary_md").notNull().default(""),
    homework: text("homework").notNull().default(""),
    prep: text("prep").notNull().default(""),
    planMd: text("plan_md").notNull().default(""),
    planPrep: text("plan_prep").notNull().default(""),
    recordingUrl: text("recording_url").notNull().default(""),
    source: text("source", { enum: LESSON_SOURCES }).notNull().default("manual"),
    notifiedAt: integer("notified_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("lessons_date").on(t.date, t.startTime),
    index("lessons_subject_date").on(t.subjectId, t.date),
  ],
);

export const materialSets = sqliteTable(
  "material_sets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    studentId: integer("student_id")
      .notNull()
      .references(() => students.id),
    subjectId: integer("subject_id")
      .notNull()
      .references(() => subjects.id),
    category: text("category", { enum: MATERIAL_CATEGORIES }).notNull().default("other"),
    title: text("title").notNull(),
    note: text("note").notNull().default(""),
    notifiedAt: integer("notified_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("material_sets_subject").on(t.subjectId)],
);

export const files = sqliteTable(
  "files",
  {
    id: text("id").primaryKey(),
    setId: integer("set_id").references(() => materialSets.id),
    lessonId: integer("lesson_id").references(() => lessons.id),
    originalName: text("original_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    kind: text("kind", { enum: FILE_KINDS }).notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("files_set").on(t.setId, t.sortOrder),
    index("files_lesson").on(t.lessonId, t.sortOrder),
    index("files_sha").on(t.sha256),
  ],
);

export const activity = sqliteTable(
  "activity",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    actor: text("actor").notNull().default("工作人员"),
  },
  (t) => [index("activity_at").on(t.at)],
);

export const availability = sqliteTable(
  "availability",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerType: text("owner_type", { enum: AVAILABILITY_OWNERS }).notNull(),
    subjectId: integer("subject_id").references(() => subjects.id),
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("availability_owner").on(t.ownerType, t.subjectId)],
);

export type Student = typeof students.$inferSelect;
export type Subject = typeof subjects.$inferSelect;
export type Lesson = typeof lessons.$inferSelect;
export type MaterialSet = typeof materialSets.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type Activity = typeof activity.$inferSelect;
export type Availability = typeof availability.$inferSelect;

export const demoRequests = sqliteTable("demo_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestKey: text("request_key").notNull().unique(),
  organization: text("organization").notNull(),
  contact: text("contact").notNull(),
  topic: text("topic").notNull(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

// 只保存教务确认过的内容。修订时另存一份，避免未审核的改动覆盖已发布版本。
export const courseware = sqliteTable("courseware", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull().default(""),
  pages: text("pages").notNull().default("[]"),
  published: integer("published", { mode: "boolean" }).notNull().default(false),
  lessonId: integer("lesson_id").notNull().default(0),
  jobId: text("job_id").notNull().default(""),
  createdAt: createdAt(),
});

// 教务核对后按版本保存，向查看端发试题与放出解析分开进行。
export const examPapers = sqliteTable("exam_papers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  studentId: integer("student_id").notNull().references(() => students.id),
  title: text("title").notNull().default(""),
  paper: text("paper").notNull().default("{}"),
  access: text("access", { enum:["private","questions","solutions"] }).notNull().default("private"),
  createdAt: createdAt(),
});

// 教务内部评估。examId 为 0 表示校内考试，专项卷逐题得分由服务端合计。
export const assessments = sqliteTable("assessments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  studentId: integer("student_id").notNull().references(() => students.id),
  subjectId: integer("subject_id").notNull().references(() => subjects.id),
  examId: integer("exam_id").notNull().default(0),
  date: text("date").notNull().default(""),
  title: text("title").notNull().default(""),
  earned: integer("earned").notNull().default(0),
  possible: integer("possible").notNull().default(100),
  scores: text("scores").notNull().default("[]"),
  note: text("note").notNull().default(""),
  revision: integer("revision").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
}, t => [index("assessment_history").on(t.studentId, t.date, t.subjectId)]);

// 内部教研与回访，只记档案来源标识，不复制原始群消息或模型对话。
export const followUps = sqliteTable("follow_ups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  studentId: integer("student_id").notNull().references(() => students.id),
  subjectId: integer("subject_id").notNull().references(() => subjects.id),
  source: text("source").notNull().default(""),
  observation: text("observation").notNull().default(""),
  action: text("action").notNull().default(""),
  owner: text("owner").notNull().default(""),
  due: text("due").notNull().default(""),
  outcome: text("outcome").notNull().default(""),
  closedOn: text("closed_on").notNull().default(""),
  revision: integer("revision").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index("follow_up_queue").on(t.studentId, t.closedOn, t.due)]);

export type Assessment = typeof assessments.$inferSelect;
export type FollowUp = typeof followUps.$inferSelect;

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  deckId: integer("deck_id").notNull().references(() => courseware.id),
  page: integer("page").notNull().default(0),
  date: text("date").notNull().default(""),
  correct: integer("correct", { mode: "boolean" }).notNull().default(false),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("reviews_deck").on(t.deckId, t.page)]);

export const inbox = sqliteTable("inbox", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull().default("wechat"),
  body: text("body").notNull().default(""),
  dedup: text("dedup").notNull().unique(),
  handled: integer("handled", { mode: "boolean" }).notNull().default(false),
  lessonId: integer("lesson_id").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [index("inbox_pending").on(t.handled, t.id)]);

// 自动同步和普通待确认箱分开。原文只保留在采集端，整条消息一次写入、一次重试。
export const groupSources = sqliteTable("group_sources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: text("message_id").notNull().unique(),
  channel: text("channel").notNull().default(""),
  recordedAt: integer("recorded_at").notNull().default(0),
  original: text("original").notNull().default(""),
  delivery: text("delivery").notNull().default("local"),
  createdAt: createdAt(),
}, t => [index("group_delivery").on(t.delivery, t.id)]);

export const groupEntries = sqliteTable("group_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceId: integer("source_id").notNull().references(() => groupSources.id),
  kind: text("kind").notNull().default("other"),
  subject: text("subject").notNull().default(""),
  day: text("day").notNull().default(""),
  text: text("text").notNull().default(""),
  due: text("due").notNull().default(""),
  cancelledBy: integer("cancelled_by").notNull().default(0),
}, t => [index("group_day").on(t.kind, t.day), index("group_origin").on(t.sourceId)]);
