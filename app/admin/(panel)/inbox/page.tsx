import Link from "next/link";
import { dismiss } from "@/app/admin/inbox-actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/admin/buttons";
import { requireAdmin } from "@/lib/auth";
import { listInbox } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { Receive } from "./receive";

export const metadata = { title: "待确认箱" };

export default async function Inbox({ searchParams }: PageProps<"/admin/inbox">) {
  await requireAdmin();
  const done = (await searchParams).view === "done";
  const items = listInbox(done);
  return <>
    <PageHeader title="待确认箱" description="接收粘贴或通过接口投递的文字。只有教务确认后才会更新课程。"
      actions={<Link className="py-3 text-brand" href="/admin/import">直接导入群消息</Link>} />
    <div className="grid items-start gap-8 lg:grid-cols-[2fr_3fr]">
      <Receive />
      <section className="min-w-0">
        <nav className="mb-3 flex gap-5 font-medium text-brand">
          <Link aria-current={!done ? "page" : undefined} className="py-3 aria-current:underline" href="/admin/inbox">待确认</Link>
          <Link aria-current={done ? "page" : undefined} className="py-3 aria-current:underline" href="/admin/inbox?view=done">已处理</Link>
        </nav>
        {!items.length && <p>暂无{done ? "已处理" : "待确认"}材料。</p>}
        {items.map(item => <article className="border-t border-rule py-4" key={item.id}>
          <p className="text-sm text-ink-2">{item.kind === "meeting" ? "腾讯会议转写" : "企微群消息"}　{formatDateTime(item.createdAt)}</p>
          <details className="my-2 wrap-anywhere">
            <summary className="cursor-pointer py-2 font-medium">{item.body.slice(0, 60)}{item.body.length > 60 ? "…" : ""}</summary>
            <p className="max-h-72 overflow-y-auto whitespace-pre-wrap">{item.body}</p>
          </details>
          <div className="flex flex-wrap items-center gap-5 text-brand">
            {!done && <Link className="py-3" href={`/admin/import?item=${item.id}`}>识别并匹配课程</Link>}
            {item.lessonId > 0 && <Link className="py-3" href={`/admin/lessons/${item.lessonId}`}>查看关联课程</Link>}
            {done && !item.lessonId && <span className="text-ink-3">已忽略</span>}
            <Link className="py-3" href={`/admin/courseware?item=${item.id}`}>选作备课材料</Link>
            {!done && <ActionButton action={dismiss.bind(null, item.id)} confirm={{ title: "忽略材料？", description: "原文会留在已处理列表，不写入课程。", confirmText: "确认忽略" }}>忽略</ActionButton>}
          </div>
        </article>)}
      </section>
    </div>
  </>;
}
