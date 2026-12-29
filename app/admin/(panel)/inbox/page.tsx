import Link from "next/link";
import { ArrowRight, ChevronDown, ClipboardPlus } from "lucide-react";
import { dismiss } from "@/app/admin/inbox-actions";
import { ActionButton } from "@/components/admin/buttons";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { inboxStatus } from "@/lib/inbox-status";
import { countPendingInbox, groupSyncCounts, listInbox } from "@/lib/queries";
import { groupDemo } from "@/lib/services/group-ocr";
import { localReader } from "@/lib/services/local-sync";
import { formatDateTime } from "@/lib/time";
import { GroupDemo } from "./group-demo";
import { GroupArchive } from "./group-archive";
import { Receive } from "./receive";

export const metadata = { title: "待确认箱" };

export default async function Inbox({ searchParams }: PageProps<"/admin/inbox">) {
  await requireAdmin();
  const { view } = await searchParams;
  const local = localReader();
  if (local || view === "auto") return <GroupArchive local={local} />;
  const auto = groupSyncCounts().total;
  const done = view === "done";
  const pending = countPendingInbox();
  const items = listInbox(done);
  const demo = groupDemo();
  return (
    <>
      <PageHeader
        title="待确认箱"
        description={demo ? "本机示例 · 连续两次读到相同文字才会入箱，教务确认后才会更新课程。"
          : "这里处理手动导入与会议转写。已绑定客户群的教学消息会直接进入自动归档。"}
        actions={<Button asChild variant="outline"><Link href="/admin/import">直接导入群消息</Link></Button>}
      />
      <div className="grid items-start gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        <nav aria-label="材料状态" className="flex gap-6 border-b border-rule">
          <Link aria-current={!done ? "page" : undefined} href="/admin/inbox"
            className="-mb-px flex min-h-11 items-center gap-2 border-b-2 border-transparent text-ink-2 hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand">
            待确认 <span className="tabular text-sm">{pending}</span>
          </Link>
          <Link aria-current={done ? "page" : undefined} href="/admin/inbox?view=done"
            className="-mb-px flex min-h-11 items-center border-b-2 border-transparent text-ink-2 hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand">
            已处理
          </Link>
          {auto > 0 && <Link href="/admin/inbox?view=auto" className="flex min-h-11 items-center gap-2 font-medium text-brand">
            自动归档 <span className="tabular text-sm">{auto}</span>
          </Link>}
        </nav>

        {!demo && !done && (
          <details className="group min-w-0 rounded-lg border border-rule bg-surface lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium text-brand">
              <ClipboardPlus className="size-5" aria-hidden />
              粘贴新材料
              <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <Receive />
          </details>
        )}

        <section aria-label={done ? "已处理材料" : "待确认材料"} className="min-w-0 divide-y divide-rule lg:col-start-1 lg:row-start-2">
          {items.length === 0 && (
            <div className="py-6">
              <h2 className="font-medium text-ink">{done ? "还没有已处理的材料" : "当前没有待确认材料"}</h2>
              <p className="mt-2 text-sm text-ink-2">
                {done ? "保存到课程或忽略的材料会出现在这里。"
                  : demo ? "运行单群演示后，在这里核对新收到的文字。"
                    : "可以展开“粘贴新材料”手动收件，也可以等待接口投递。"}
              </p>
            </div>
          )}
          {items.map((item) => {
            const status = inboxStatus(item);
            const recalled = status === "recalled";
            const fullText = item.body.length > 68 || item.body.includes("\n");
            return (
              <article className="min-w-0 space-y-3 py-4" key={item.id}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                  <span>{item.kind === "meeting" ? "腾讯会议转写" : "企微群消息"}</span>
                  <time className="tabular" dateTime={item.createdAt.toISOString()}>
                    {formatDateTime(item.createdAt)}
                  </time>
                  {status === "ignored" && <span className="ml-auto">已忽略</span>}
                  {status === "linked" && <span className="ml-auto text-success">已关联课程</span>}
                </div>
                {recalled ? (
                  <p className="text-warning">原消息已撤回{item.lessonId > 0 && "，请复核关联课程。"}</p>
                ) : fullText ? (
                  <details className="group wrap-anywhere">
                    <summary className="cursor-pointer list-none leading-relaxed">
                      <span className="line-clamp-2 group-open:hidden">{item.body}</span>
                      <span className="inline-flex min-h-11 items-center gap-1 text-sm text-brand">
                        <span className="group-open:hidden">展开原文</span>
                        <span className="hidden group-open:inline">收起原文</span>
                        <ChevronDown className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                      </span>
                    </summary>
                    <p className="max-h-72 overflow-y-auto leading-relaxed whitespace-pre-wrap" tabIndex={0}>{item.body}</p>
                  </details>
                ) : <p className="leading-relaxed wrap-anywhere">{item.body}</p>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {!done && (
                    <Button asChild>
                      <Link href={`/admin/import?item=${item.id}`}>识别并匹配课程<ArrowRight aria-hidden /></Link>
                    </Button>
                  )}
                  {item.lessonId > 0 && (item.lessonAvailable ? (
                    <Link className="py-3 font-medium text-brand hover:underline" href={`/admin/lessons/${item.lessonId}`}>查看关联课程</Link>
                  ) : <span className="text-sm text-ink-2">关联课程已删除</span>)}
                  {!recalled && (
                    <Link className="py-3 text-sm text-ink-2 hover:text-brand hover:underline" href={`/admin/courseware?item=${item.id}`}>选作备课材料</Link>
                  )}
                  {!done && (
                    <ActionButton action={dismiss.bind(null, item.id)} variant="ghost" size="default"
                      confirm={{ title: "忽略材料？", description: "原文会留在已处理列表，不写入课程。", confirmText: "确认忽略" }}>
                      忽略
                    </ActionButton>
                  )}
                </div>
              </article>
            );
          })}
          {items.length === 100 && <p className="py-3 text-sm text-ink-2">这里显示最近 100 条材料。</p>}
        </section>
        {demo && (
          <aside className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <GroupDemo group={demo.group} teacher={demo.teacher} mode={demo.mode} />
          </aside>
        )}
      </div>
    </>
  );
}
