"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { addWindow, removeWindow, type WindowResult } from "@/lib/availability";
import { scheduleSelection } from "@/lib/schedule-check";
import type { ProposedSlot } from "@/lib/scheduler";
import {
  applyScheduleSlots,
  proposeScheduleForWeek,
  type ScheduleOutcome,
  type ScheduleProposal,
} from "@/lib/services/schedule";

export type { ScheduleProposal, ScheduleOutcome };

const owner = z.number().int().positive().nullable();

export async function addWindowAction(subjectId: number | null, formData: FormData): Promise<WindowResult> {
  await requireAdmin();
  if (!owner.safeParse(subjectId).success) return { error: "科目不存在" };
  const result = addWindow(subjectId, formData);
  if (result.ok) revalidatePath("/admin/scheduling");
  return result;
}

export async function removeWindowAction(subjectId: number | null, id: number): Promise<WindowResult> {
  await requireAdmin();
  if (!owner.safeParse(subjectId).success) return { error: "科目不存在" };
  const result = removeWindow(id, subjectId);
  revalidatePath("/admin/scheduling");
  return result;
}

export async function generateScheduleAction(anchor: string): Promise<ScheduleProposal> {
  await requireAdmin();
  return proposeScheduleForWeek(anchor);
}

export async function applyScheduleAction(week: string, slots: ProposedSlot[]): Promise<ScheduleOutcome> {
  await requireAdmin();
  const parsed = scheduleSelection.safeParse({ week, slots });
  if (!parsed.success) return { error: "建议中的日期或时间与目标周不符，请重新生成" };
  const result = applyScheduleSlots(parsed.data.slots, { proposalWeek: parsed.data.week });
  if (result.created) revalidatePath("/", "layout");
  return { ...result, week };
}
