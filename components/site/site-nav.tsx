"use client";

import Link from "next/link";
import { useReadingSection } from "./reading-flow";
import { cn } from "cn";

const ITEMS = [
  { href: "/", label: "今天", match: (path: string) => path === "/" },
  { href: "/schedule", label: "课表", match: (path: string) => path.startsWith("/schedule") },
  {
    href: "/materials",
    label: "资料",
    match: (path: string) => path.startsWith("/materials"),
  },
  {
    href: "/subjects",
    label: "科目",
    match: (path: string) => path.startsWith("/subjects"),
  },
] as const;

export function SiteNav() {
  const pathname = useReadingSection();
  return (
    <nav aria-label="主导航" className="ml-auto hidden items-center gap-0.5 lg:flex">
      {ITEMS.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center rounded-md px-4 text-base transition-colors duration-150",
              active ? "bg-white/15 font-medium text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
