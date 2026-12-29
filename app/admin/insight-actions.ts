"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { briefModes } from "@/lib/insight-brief";
import { windowInput } from "@/lib/insights";
import { insightData } from "@/lib/services/insights";
import { analyzeTeaching } from "@/lib/services/insight-agent";
import { requireAdmin } from "@/lib/auth";
import { assessmentInput, caseInput, closeInput } from "@/lib/assessment";
import { saveAssessment, saveFollowUp, closeFollowUp, type Saved } from "@/lib/services/assessments";

function refresh(result: Saved) {
  if (result.id) {
    revalidatePath("/admin");
    revalidatePath("/admin/insights");
  }
  return result;
}

export async function registerAssessment(input: unknown): Promise<Saved> {
  await requireAdmin();
  const parsed = assessmentInput.safeParse(input);
  if (!parsed.success) return { error: "请核对日期、科目和分值，确认后再保存。" };
  const result = saveAssessment(parsed.data);
  if (result.id && parsed.data.kind === "exam") revalidatePath("/admin/exams/" + parsed.data.examId);
  return refresh(result);
}
export async function arrangeFollowUp(input: unknown): Promise<Saved> {
  await requireAdmin();
  const parsed = caseInput.safeParse(input);
  if (!parsed.success) return { error: "请填写观察、行动、负责人和跟进日期，并确认内容。" };
  return refresh(saveFollowUp(parsed.data));
}
export async function finishFollowUp(input: unknown): Promise<Saved> {
  await requireAdmin();
  const parsed = closeInput.safeParse(input);
  if (!parsed.success) return { error: "请核对并填写实际跟进结果。" };
  return refresh(closeFollowUp(parsed.data));
}

export async function requestStudyBrief(input: unknown) {
  await requireAdmin();
  const parsed = z
    .object({
      scope: windowInput,
      goal: z.enum(briefModes),
      confirm: z.literal(true),
      selected: z
        .array(
          z.object({
            key: z.string().max(15),
            subjectId: z.number().int().positive(),
            day: z.string().max(10),
            subject: z.string().max(80),
            type: z.string().max(16),
            text: z.string().max(420),
          }),
        )
        .min(1)
        .max(12),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "请核对发送范围并确认授权。" };
  const { scope, goal, selected } = parsed.data;
  const { excerpts } = insightData(scope);
  const rows = selected.flatMap((s) =>
    excerpts.filter(
      (e) =>
        e.key === s.key &&
        e.day === s.day &&
        e.subjectId === s.subjectId &&
        e.subject === s.subject &&
        e.type === s.type &&
        e.text === s.text,
    ),
  );
  if (rows.length !== selected.length || new Set(rows.map((x) => x.key)).size !== selected.length)
    return { error: "选中的记录已有变化，请刷新后重新确认。" };
  try {
    return { plans: await analyzeTeaching(rows, goal) };
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    if (reason === "limit") return { error: "生成较频繁，请稍后再试。" };
    if (reason === "unconfigured") return { error: "主站暂未配置模型，请先使用本地学情记录。" };
    if (["citation", "insufficient"].includes(reason))
      return { error: "本次研判没有通过依据核对，请检查选材或补充一次复测。" };
    return { error: "模型暂未返回可用研判。原有学情和跟进记录未变。" };
  }
}
