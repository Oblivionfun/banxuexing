import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { adminGroups } from "@/components/admin/admin-links";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "更多" };

const items = adminGroups.flatMap(group => group.links).filter(link => link.more);

export default function MorePage() {
  return (
    <>
      <PageHeader title="更多" />

      <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule bg-surface">
        {items.map(({ href, label, more, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 px-4 py-4 transition-colors duration-150 hover:bg-brand-tint/40"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-brand-tint text-brand">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{label}</span>
                <span className="mt-0.5 block text-sm text-ink-3">{more}</span>
              </span>
              <ChevronRight className="size-4 text-ink-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
      >
        看看家长端的效果
        <ExternalLink className="size-4" aria-hidden />
      </Link>
    </>
  );
}
