import { z } from "zod";
import { parseTeacherProfile, visibleProfile, type TeacherProfile } from "@/lib/teacher-profile";

export const teacherKinds = [
  { value: "tutor", label: "家教老师" },
  { value: "staff", label: "专职老师" },
] as const;
export type TeacherKind = (typeof teacherKinds)[number]["value"];
export type TeacherSubject = { id: number; name: string; hue: number };
export const teacherKindName = (kind: TeacherKind) => teacherKinds.find(item => item.value === kind)!.label;

export function teacherFilter(raw: unknown) {
  return teacherKinds.find(item => item.value === raw)?.value;
}

// 不沿用原件标题和姓名。联系方式、证件等明显的隐私字段整项隐藏，发布前仍需人工核对。
function sensitive(text: string) {
  const value = text.normalize("NFKC").replace(/[\s\p{Cf}]/gu, "");
  return /电话|联系[方电]|手机|微信|微号|邮箱|邮件|身份证|证件号|银行卡|学号|住址|地址|姓名|出生日期|QQ|(?:https?:\/\/|www\.)|@/iu.test(value)
    || /\d{7}/.test(value.replace(/[-().]/g, ""));
}

export function sharedProfile(text: string): { profile: TeacherProfile; hidden: boolean } {
  const original = visibleProfile(parseTeacherProfile(text));
  let hidden = !!original.title;
  function keep(value: string) {
    if (!sensitive(value)) return true;
    hidden = true;
    return false;
  }
  function cleanLines(text: string) {
    // 兼容 OCR 把隐私字段的标签与内容拆在两行的情况。
    let skipNext = false;
    return text.split("\n").filter(line => {
      const skip = skipNext;
      const safe = keep(line);
      skipNext = !safe && /[:：]\s*$/.test(line);
      return safe && !skip;
    }).join("\n").trim();
  }
  const sections = original.sections.filter(section => keep(section.title)).map(section => ({
    title: section.title,
    text: cleanLines(section.text),
    groups: section.groups.map(group => ({
      index: group.index && keep(group.index) ? group.index : null,
      items: group.items.filter(item => keep(item.label) && keep(item.value)),
    })),
  }));
  return { profile: visibleProfile({ title: "", sections }), hidden };
}

const identity = z.object({
  name: z.string().trim().min(1, "请填老师称呼").max(24, "称呼最多 24 字")
    .refine(text => !sensitive(text) && !/[\p{Cc}\p{Cf}]/u.test(text), "请只填写老师称呼，去除联系方式"),
  kind: z.enum(["tutor", "staff"]),
  subjects: z.array(z.number().int().positive()).min(1, "请至少选择一门科目").max(50)
    .refine(ids => new Set(ids).size === ids.length, "请勿重复选择科目"),
});
const draft = identity.extend({
  raw: z.string().trim().min(1, "请填写简历").max(10000, "简历最多 10000 字")
    .refine(text => !/[\uFFFD\u0000]/u.test(text), "请检查文件编码，使用 UTF-8 纯文本"),
}).strict();
export type TeacherDraft = z.infer<typeof draft>;

const key = z.object({ id: z.uuid(), revision: z.number().int().nonnegative() });
export const teacherChange = z.discriminatedUnion("action", [
  key.extend({ action: z.literal("save"), ...draft.shape }).strict(),
  key.extend({ action: z.literal("publish"), confirm: z.literal(true) }).strict(),
  key.extend({ action: z.literal("withdraw") }).strict(),
]);

// 快照只存核对过的展示字段。以后更改草稿或文本清理规则，都不会改变已经展示的简历。
const published = identity.extend({
  profile: z.object({
    title: z.literal(""),
    sections: z.array(z.object({
      title: z.string(), text: z.string(),
      groups: z.array(z.object({
        index: z.string().nullable(),
        items: z.array(z.object({ label: z.string(), value: z.string() })),
      })),
    })).min(1),
  }),
});
export type PublishedTeacher = z.infer<typeof published>;
export const teacherRecord = key.extend({
  updated: z.number().int().positive(),
  draft,
  published: published.nullable(),
  changed: z.boolean(),
});
export type TeacherRecord = z.infer<typeof teacherRecord>;
export const teacherStatus = (row: TeacherRecord) =>
  !row.published ? "仅教务可见" : row.changed ? "新版待发布" : "已发布";
