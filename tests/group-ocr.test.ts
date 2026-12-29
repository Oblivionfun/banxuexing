import { expect, it } from "vitest";
import { readGroupFrame } from "@/lib/group-ocr";

const target = { group: "伴学星示例群", teacher: "示例老师" };
const teacher = { name: target.teacher, content: "数学课后总结\n作业：完成第六页", name_source: "ocr_visible", review_required: true };
const frame = { schema_version: 1, draft: true, matched: true, messages: [teacher, { ...teacher, name: "示例家长" }] };

it("群名和发送人均需匹配，不接受群主推断或已确认的外部结果", () => {
  expect(readGroupFrame(frame, target).drafts).toHaveLength(1);
  expect(readGroupFrame({ ...frame, matched: false }, target).drafts).toEqual([]);
  expect(readGroupFrame(frame, { ...target, teacher: "另一位老师" }).drafts).toEqual([]);
  expect(() => readGroupFrame({ ...frame, draft: false }, target)).toThrow();
  expect(() => readGroupFrame({ ...frame, messages: [{ ...teacher, name_source: "group_owner_mapping" }] }, target)).toThrow();
});

it("相同内容换行变化仍能去重，不同日期、不同群的去重键独立", () => {
  const key = readGroupFrame(frame, target, "2026-12-23").drafts[0].id;
  const wrapped = { ...frame, messages: [{ ...teacher, content: teacher.content.replace("\n", " ") }] };
  expect(readGroupFrame(wrapped, target, "2026-12-23").drafts[0].id).toBe(key);
  expect(readGroupFrame(frame, target, "2026-12-24").drafts[0].id).not.toBe(key);
  expect(readGroupFrame(frame, { ...target, group: "另一个群" }, "2026-12-23").drafts[0].id).not.toBe(key);
});

it("原生消息与图片间只合并空白、全半角标点差异，数学上标不丢失", () => {
  const key = (name_source: string, content: string) => readGroupFrame({
    ...frame, messages: [{ ...teacher, name_source, content, time: "2024-01-10 23:27" }],
  }, target).drafts[0].id;
  expect(key("ax_row", "数学作业: x²")).toBe(key("ocr_visible", "数学作业：\nx²"));
  expect(key("ax_row", "数学作业: x²")).not.toBe(key("ax_row", "数学作业: x2"));
});
