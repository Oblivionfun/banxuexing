import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth";
import { getStudent, listSubjects } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { HistoryImport } from "./history-import";

export const metadata: Metadata = { title: "批量补录历史进度" };

export default async function HistoryPage() {
  await requireAdmin();
  const student = getStudent();
  const subjects = listSubjects().map(({ id, name, hue }) => ({ id, name, hue }));
  return (
    <>
      <PageHeader title="批量补录历史进度" back={{ href: "/admin/upload", label: "上传资料" }}
        description="每节课生成一本带日期的笔记，家长和老师可在资料页查看。课表和课时保持不变。" />
      <HistoryImport owner={student.name} subjects={subjects} today={todayKey()} />
    </>
  );
}
