"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { fieldErrorsOf } from "@/lib/form";
import { historySchema } from "@/lib/history";
import { archiveHistory, HistoryConflict } from "@/lib/services/history";

export async function saveHistory(input: unknown) {
  await requireAdmin();
  const parsed = historySchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const row = issue.path[1];
    const message = typeof row === "number" ? `第 ${row + 1} 节 · ${issue.message}` : Object.values(fieldErrorsOf(parsed.error))[0];
    return { ok: false, error: message } as const;
  }
  try {
    const sets = archiveHistory(parsed.data);
    revalidatePath("/", "layout");
    return { ok: true, sets } as const;
  } catch (error) {
    if (error instanceof HistoryConflict) return { ok: false, error: error.message } as const;
    throw error;
  }
}
