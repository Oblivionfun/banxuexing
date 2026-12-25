import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Info } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { isAiConfigured } from "@/lib/env";
import { inboxResultLabel, inboxStatus } from "@/lib/inbox-status";
import { getInboxItem, getLesson, listInbox, listSubjects } from "@/lib/queries";
import { formatDateWithWeekday, todayKey } from "@/lib/time";
import { ImportFlow } from "./import-flow";

export const metadata: Metadata = { title: "导入群消息" };

const back = { href: "/admin/inbox", label: "返回待确认箱" };

export default async function ImportPage({ searchParams }: PageProps<"/admin/import">) {
  await requireAdmin();
  const { item } = await searchParams;
  const row = typeof item === "string" ? getInboxItem(Number(item)) : undefined;
  const status = inboxStatus(row);
  if (item !== undefined && status !== "pending") {
    const lesson = row?.lessonId ? getLesson(row.lessonId)?.lesson : undefined;
    const pending = listInbox();
    const next = pending.find((other) => row && other.id < row.id) ?? pending[0];
    return (
      <>
        <PageHeader back={back} title={inboxResultLabel[status]} />
        <section className="max-w-2xl space-y-5">
          <div className="flex items-start gap-3 border-b border-rule pb-5">
            {status === "linked" ? (
              <CheckCircle2 className="size-6 shrink-0 text-success" aria-hidden />
            ) : <Info className="size-6 shrink-0 text-ink-2" aria-hidden />}
            <div className="min-w-0 space-y-2">
              {status === "missing" && <p>请检查链接，或回到待确认箱重新选择。</p>}
              {status === "ignored" && <p>原文保留在已处理列表，没有写入课程。</p>}
              {status === "recalled" && <p>{row?.lessonId ? "课程内容保持不变，请复核关联课程。" : "原文已移除，没有写入课程。"}</p>}
              {lesson ? (
                <>
                  <p className="font-medium text-ink">
                    {lesson.subject.name} · {formatDateWithWeekday(lesson.date)} {lesson.startTime}–{lesson.endTime}
                  </p>
                  {lesson.topic && <p className="wrap-anywhere text-ink-2">{lesson.topic}</p>}
                  <div className="flex flex-wrap gap-x-5 font-medium text-brand">
                    <Link className="py-3 hover:underline" href={`/admin/lessons/${lesson.id}`}>查看关联课程</Link>
                    <Link className="py-3 hover:underline" href={`/lessons/${lesson.id}`}>看家长端效果</Link>
                  </div>
                </>
              ) : row?.lessonId ? (
                <p>关联课程已删除。可到<Link href="/admin/trash" className="text-brand hover:underline">回收站</Link>查看。</p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {next ? (
              <Button asChild>
                <Link href={`/admin/import?item=${next.id}`}>处理下一条<ArrowRight aria-hidden /></Link>
              </Button>
            ) : <span className="text-ink-2">暂无其他待确认材料。</span>}
            <Link className="py-3 text-brand hover:underline" href="/admin/inbox?view=done">查看已处理材料</Link>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={back}
        title={row?.kind === "meeting" ? "核对会议转写" : row ? "核对群消息" : "导入群消息"}
        description={row ? "请先识别，再核对科目、日期和课程。确认保存前不会修改档案。"
          : "粘贴一条课前计划或课后总结，识别后核对课程和内容，再保存到档案。"}
      />
      <ImportFlow
        key={row?.id}
        itemId={row?.id}
        initial={row?.body}
        today={todayKey(row?.createdAt)}
        aiEnabled={isAiConfigured()}
        subjects={listSubjects().map(({ id, name, hue, teacherName, lessonMinutes }) => ({
          id, name, hue, teacherName, lessonMinutes,
        }))}
      />
    </>
  );
}
