"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { fieldErrorsOf } from "@/lib/form";
import { changeTeacher } from "@/lib/services/teachers";
import { teacherChange } from "@/lib/teacher-directory";

export async function updateTeacherAction(input: unknown): Promise<Record<string, string>> {
  await requireAdmin();
  const parsed = teacherChange.safeParse(input);
  if (!parsed.success) {
    const errors = fieldErrorsOf(parsed.error);
    if (errors.name || errors.subjects || errors.raw) return errors;
    return { form: "请核对简历和发布状态后重试。" };
  }
  const result = changeTeacher(parsed.data);
  if (result.error) return { form: result.error };
  revalidatePath("/", "layout");
  if (parsed.data.revision === 0) redirect("/admin/teachers/" + parsed.data.id);
  return {};
}
