import Link from "next/link";
import { handleRequest } from "@/app/admin/request-actions";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { listDemoRequests } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "演示预约" };

export default async function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  await requireAdmin();
  const params = await searchParams;
  const handled = params.status === "done";
  const page = Math.min(100000, Math.max(1, Math.floor(Number(params.page)) || 1));
  const limit = 20;
  const requests = listDemoRequests(handled, page, limit);
  const base = handled ? "?status=done&page=" : "?status=pending&page=";
  return (
    <>
      <PageHeader title="演示预约" description="请按访客留下的联系方式约定演示时间。" />
      <nav className="flex gap-6 text-brand">
        <Link className="py-3 aria-[current=page]:underline" aria-current={!handled ? "page" : undefined} href="/admin/requests">待联系</Link>
        <Link className="py-3 aria-[current=page]:underline" aria-current={handled ? "page" : undefined} href="/admin/requests?status=done">已联系</Link>
      </nav>
      {!requests.length && <p className="py-6">暂无{handled ? "已联系" : "待联系"}的预约。</p>}
      {requests.slice(0, limit).map((row) => (
        <article key={row.id} className="flex flex-wrap items-center justify-between gap-4 border-t border-rule py-5">
          <div className="min-w-0 wrap-anywhere">
            <h2 className="font-semibold">{row.organization}</h2>
            <p>{row.contact}</p>
            <p className="text-sm text-ink-2">{row.topic} · {formatDateTime(row.createdAt)}</p>
          </div>
          <form action={handleRequest}>
            <input type="hidden" name="id" value={row.id} />
            <Button name="status" value={handled ? "pending" : "done"} variant="outline">
              {handled ? "恢复为待联系" : "标为已联系"}
            </Button>
          </form>
        </article>
      ))}
      <div className="flex gap-6 py-4 text-brand">
        {page > 1 && <Link href={base + (page - 1)}>上一页</Link>}
        {requests.length > limit && <Link href={base + (page + 1)}>下一页</Link>}
      </div>
    </>
  );
}
