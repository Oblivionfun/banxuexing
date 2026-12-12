import Link from "next/link";
import { isAdmin } from "@/lib/auth";
import { BrandBar } from "@/components/site/brand-bar";
import { SiteBottomNav } from "@/components/site/site-bottom-nav";
import { SiteNav } from "@/components/site/site-nav";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="paper-grid min-h-dvh">
      <BrandBar>
        <SiteNav />
        <div className="ml-auto flex items-center gap-4 text-sm lg:ml-4 lg:border-l lg:border-white/30 lg:pl-5">
          {await isAdmin() && <Link className="py-3" href="/admin">教务工作台</Link>}
          <Link className="py-3" href="/welcome">官网</Link>
        </div>
      </BrandBar>
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:pb-20">
        {children}
      </main>
      <SiteBottomNav />
    </div>
  );
}
