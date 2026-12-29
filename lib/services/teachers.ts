import "server-only";
import type { z } from "zod";
import { getDb } from "@/lib/db";
import { getTeacherRecord, listSubjects, logActivity, setSetting } from "@/lib/queries";
import { sharedProfile, teacherRecord, type teacherChange } from "@/lib/teacher-directory";
import { teacherPrefix } from "@/lib/teacher-queries";

export function changeTeacher(input: z.infer<typeof teacherChange>, actor = "工作人员") {
  const { id, revision, action } = input;
  return getDb().transaction(() => {
    const prior = getTeacherRecord(id);
    if ((prior?.revision ?? 0) !== revision || (!prior && action !== "save")) {
      return { error: "简历已变更，请刷新页面后重新核对。" };
    }
    const draft = input.action === "save"
      ? { name: input.name, kind: input.kind, subjects: input.subjects, raw: input.raw }
      : prior!.draft;
    const valid = new Set(listSubjects().map(subject => subject.id));
    if (action !== "withdraw" && draft.subjects.some(subjectId => !valid.has(subjectId))) {
      return { error: "关联科目已变更，请重新选择后保存。" };
    }
    let published = prior?.published ?? null;
    if (action === "publish") {
      const { profile } = sharedProfile(draft.raw);
      if (!profile.sections.length) return { error: "预览没有可展示的内容，请补充教学经历或教学方法。" };
      published = { name: draft.name, kind: draft.kind, subjects: draft.subjects, profile: { ...profile, title: "" } };
    }
    if (action === "withdraw") published = null;
    const row = teacherRecord.parse({
      id, draft, published, revision: revision + 1,
      updated: Date.now(), changed: !!published && action === "save",
    });
    setSetting(teacherPrefix + id, JSON.stringify(row));
    const summary = { save: "已保存老师简历草稿", publish: "已发布老师简历", withdraw: "已撤回老师简历" };
    logActivity({ actor, entityType: "teacher", entityId: id, action: prior ? "update" : "create", summary: summary[action] });
    return { error: "" };
  }, { behavior: "immediate" });
}
