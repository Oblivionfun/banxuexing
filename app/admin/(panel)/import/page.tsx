import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { isAiConfigured } from "@/lib/env";
import { requireAdmin } from "@/lib/auth";
import { getInboxItem, listSubjects } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { ImportFlow } from "./import-flow";

export const metadata: Metadata = { title: "导入群消息" };

export default async function ImportPage({ searchParams }: PageProps<"/admin/import">) {
  await requireAdmin();
  const { item } = await searchParams;
  const row = item ? getInboxItem(Number(item)) : undefined;
  return (
    <>
      <PageHeader
        back={{ href: "/admin/inbox", label: "返回待确认箱" }}
        title={row?.kind === "meeting" ? "核对会议转写" : "导入群消息"}
        description="把老师在群里发的课前计划或课后总结粘贴进来，自动认出是哪科哪天、对应哪节课。确认无误再保存。"
      />
      {item && (!row || row.handled) ? <p>该条材料已经处理或不存在，请返回待确认箱。</p> : <ImportFlow key={row?.id} itemId={row?.id} initial={row?.body}
        today={todayKey()}
        aiEnabled={isAiConfigured()}
        subjects={listSubjects().map(({ id, name, hue, teacherName, lessonMinutes }) => ({
          id,
          name,
          hue,
          teacherName,
          lessonMinutes,
        }))}
      />}
    </>
  );
}
