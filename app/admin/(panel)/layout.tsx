import Link from "next/link";
import { ExternalLink, LogOut } from "lucide-react";
import { AdminBottomNav } from "@/components/admin/admin-bottom-nav";
import { AdminNav } from "@/components/admin/admin-nav";
import { BrandBar } from "@/components/site/brand-bar";
import { logoutAction } from "../auth-actions";

export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh">
      <BrandBar home="/admin">
        <span className="hidden sm:block rounded bg-white/15 px-1.5 py-0.5 text-xs font-medium tracking-[0.04em]">
          教务工作台
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Link className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-sm" href="/welcome">官网</Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-white/90 hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="size-4" />
            <span className="hidden sm:inline">查看学习档案</span>
            <span className="sm:hidden">档案</span>
          </Link>
          <form action={logoutAction}>
            <button
              aria-label="退出管理"
              type="submit"
              className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-white/90 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </form>
        </div>
      </BrandBar>
      <div className="mx-auto max-w-[90rem] px-4 sm:px-6 xl:grid xl:grid-cols-[11.5rem_minmax(0,1fr)]">
        <AdminNav />
        <main className="min-w-0 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:pt-8 xl:min-h-[calc(100dvh-3.5rem)] xl:border-l xl:border-rule xl:pb-20 xl:pl-7">
          {children}
        </main>
      </div>
      <AdminBottomNav />
    </div>
  );
}
