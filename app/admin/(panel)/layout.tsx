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
          管理
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Link className="inline-flex min-h-11 items-center px-2 text-sm" href="/welcome">官网</Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-white/90 hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="size-4" />
            <span className="hidden sm:inline">家长看到的页面</span>
            <span className="sm:hidden">家长端</span>
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-white/90 hover:bg-white/10 hover:text-white"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">退出</span>
            </button>
          </form>
        </div>
      </BrandBar>
      <AdminNav />
      <main className="mx-auto max-w-7xl px-4 pt-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-24">
        {children}
      </main>
      <AdminBottomNav />
    </div>
  );
}
