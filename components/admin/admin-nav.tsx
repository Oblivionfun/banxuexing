"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { cn } from "cn";
import { adminGroups } from "./admin-links";

/** 补录属于导入，带来件编号的核对流程仍属于消息。 */
export function useAdminSection() {
  const pathname = usePathname();
  const params = useSearchParams();
  if (pathname === "/admin/history") return "/admin/import";
  if (pathname === "/admin/import" && params.has("item")) return "/admin/inbox";
  return pathname;
}

export function InboxLink({ pending }: { pending: number }) {
  const active = useAdminSection() === "/admin/inbox";
  const label = pending ? `待确认箱，${pending} 条待处理` : "待确认箱";
  return (
    <Link href="/admin/inbox" aria-label={label} title={label} aria-current={active ? "page" : undefined}
      className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors duration-150 hover:bg-white/10 hover:text-white aria-[current=page]:bg-white/15">
      <MessageSquareText className="size-5" aria-hidden />
      {pending > 0 && (
        <span aria-hidden className="tabular absolute top-0 right-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-semibold text-brand ring-2 ring-brand">
          {pending > 99 ? "99+" : pending}
        </span>
      )}
    </Link>
  );
}

export function AdminNav() {
  const section = useAdminSection();
  return <nav aria-label="管理导航"
    className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] hidden max-h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] self-start overflow-y-auto py-5 pr-4 xl:block">
    {adminGroups.map(({ title, links }) => <div key={title} className="mb-4 last:mb-0">
      <h2 className="mb-1 px-3 text-sm font-medium text-ink-3">{title}</h2>
      {links.map(({ href, label, icon: Icon }) => {
        const active = section === href || (href !== "/admin" && section.startsWith(href + "/"));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={cn("flex min-h-11 items-center gap-3 rounded-md px-3 transition-colors duration-150",
            active ? "bg-brand-tint font-semibold text-brand" : "text-ink-2 hover:bg-secondary hover:text-ink")}>
          <Icon className="size-4" aria-hidden />{label}
        </Link>;
      })}
    </div>)}
  </nav>;
}
