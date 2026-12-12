"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { fieldErrorsOf } from "@/lib/form";
import { saveCompanionReportSettings } from "@/lib/services/companion-report";
import type { FormState } from "./actions";

const schema = z.object({
  profile: z.string().trim().max(6000, "学情最多 6000 字"),
  plan: z.string().trim().max(6000, "全年规划最多 6000 字"),
});

export async function saveCompanionReportAction(_previous: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const fields = schema.safeParse({ profile: form.get("profile"), plan: form.get("annualPlan") });
  if (!fields.success) return { fieldErrors: fieldErrorsOf(fields.error) };
  saveCompanionReportSettings(fields.data.profile, fields.data.plan);
  revalidatePath("/", "layout");
  return { ok: true, message: "已保存，下次生成陪伴方案时生效" };
}
