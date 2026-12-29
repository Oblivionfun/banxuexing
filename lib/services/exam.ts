import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, STUDENT_ID } from "@/lib/db";
import { examPapers } from "@/lib/db/schema";
import { cleanStudyText, examSchema, type Exam, type ExamAccess } from "@/lib/exam";
import { formulaError } from "@/lib/exam-math";
import {
  getLesson,
  getMaterialSet,
  getStudent,
  listGroupEntries,
  listMaterialSets,
  listPastLessons,
  listSubjects,
  listTeacherRecords,
  logActivity,
} from "@/lib/queries";
import { todayKey } from "@/lib/time";

export function cleanText() {
  const names = [
    getStudent().name,
    ...listSubjects().map((s) => s.teacherName),
    ...listTeacherRecords().flatMap((r) => [r.draft.name, r.published?.name ?? ""]),
  ];
  return (body: string) => cleanStudyText(body, names);
}

export function examCatalog() {
  const clean = cleanText();
  const groups = listGroupEntries().filter((i) => !i.cancelledBy && ["feedback", "assignment"].includes(i.kind));
  return [
    ...listPastLessons(todayKey())
      .filter((l) => l.status === "done")
      .map((l) => ({
        key: "L" + l.id,
        subject: l.subject.name,
        date: l.date,
        label: clean(l.topic) || "课程纪要",
        kind: "课次",
      })),
    ...listMaterialSets().map((s) => ({
      key: "M" + s.id,
      subject: s.subject.name,
      date: s.title.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? todayKey(s.createdAt),
      label: clean(s.title.replace(/^\d{4}-\d{2}-\d{2} · /, "")) + " · " + s.fileCount + " 份附件",
      kind: "资料",
    })),
    ...groups.map((g) => ({
      key: "G" + g.id,
      subject: g.subject || "未分科",
      date: g.day,
      label: clean(g.text).slice(0, 45),
      kind: g.kind === "assignment" ? "作业" : "反馈",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}
export type CatalogItem = ReturnType<typeof examCatalog>[number];
export type SourceAsset = { id: string; name: string; kind: string };
export function collectSources(keys: string[]) {
  const clean = cleanText();
  const sources: string[] = [];
  const assets: SourceAsset[] = [];
  const groups = listGroupEntries();
  const addFiles = (files: { id: string; originalName: string; kind: string; mime: string }[]) => {
    for (const f of files)
      if (
        ["image/jpeg", "image/png", "application/pdf", "text/plain", "text/markdown"].includes(
          f.mime.split(";")[0],
        )
      )
        assets.push({ id: f.id, name: clean(f.originalName), kind: f.kind });
  };
  for (const key of new Set(keys)) {
    const id = Number(key.slice(1));
    if (key[0] === "M") {
      const data = getMaterialSet(id);
      if (!data || data.subject.studentId !== STUDENT_ID || data.set.studentId !== STUDENT_ID) return;
      sources.push([data.subject.name + " · " + data.set.title, data.set.note].filter(Boolean).join("\n"));
      addFiles(data.files);
    } else if (key[0] === "L") {
      const data = getLesson(id);
      if (
        !data ||
        data.lesson.studentId !== STUDENT_ID ||
        data.lesson.status !== "done" ||
        data.lesson.date > todayKey()
      )
        return;
      const l = data.lesson;
      sources.push(
        [l.date + " · " + l.subject.name + " · " + l.topic, l.summaryMd, l.homework].filter(Boolean).join("\n"),
      );
      addFiles(data.files);
    } else {
      const g = groups.find(
        (item) => item.id === id && !item.cancelledBy && ["feedback", "assignment"].includes(item.kind),
      );
      if (!g) return;
      sources.push(g.day + " · " + g.subject + "\n" + g.text);
    }
  }
  return { text: clean(sources.join("\n\n")), assets };
}

export function saveExam(draft: Exam) {
  const exam = examSchema.parse(draft);
  if (formulaError(exam)) throw new Error("公式未通过");
  return getDb().transaction((tx) => {
    const { id } = tx
      .insert(examPapers)
      .values({ studentId: STUDENT_ID, title: exam.title, paper: JSON.stringify(exam) })
      .returning({ id: examPapers.id })
      .get();
    logActivity({ action: "create", entityType: "exam", entityId: id, summary: "已核对并保存专项卷" });
    return id;
  });
}

export function changeExamAccess(id: number, from: ExamAccess, to: ExamAccess) {
  return getDb().transaction((tx) => {
    const { changes } = tx
      .update(examPapers)
      .set({ access: to })
      .where(and(eq(examPapers.studentId, STUDENT_ID), eq(examPapers.id, id), eq(examPapers.access, from)))
      .run();
    if (changes)
      logActivity({
        action: "update",
        entityType: "exam",
        entityId: id,
        summary: to === "private" ? "已撤回专项卷" : to === "solutions" ? "已发布试题与解析" : "仅发布试题",
      });
    return changes > 0;
  });
}
