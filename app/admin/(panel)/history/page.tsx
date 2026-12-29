import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getStudent, listSubjects } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { HistoryImport } from "./history-import";

export const metadata: Metadata = { title: "导入群消息 · 批量补录" };

export default async function HistoryPage() {
  await requireAdmin();
  const student = getStudent();
  const subjects = listSubjects().map(({ id, name, hue }) => ({ id, name, hue }));
  return <HistoryImport owner={student.name} subjects={subjects} today={todayKey()} />;
}
