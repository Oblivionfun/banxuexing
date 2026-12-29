"use client";

import Link from "next/link";
import { PageHeader } from "./page-header";

const modes = [
  { id: "single", href: "/admin/import", label: "单条识别" },
  { id: "batch", href: "/admin/history", label: "批量补录" },
] as const;

export function ImportHeader({ mode, busy, dirty }: {
  mode: "single" | "batch";
  busy: boolean;
  dirty: boolean;
}) {
  return (
    <PageHeader
      title="导入群消息"
      description={mode === "single"
        ? "粘贴一条课前计划或课后总结，核对后保存到对应课程。"
        : "把多节课的反馈和附件按日期存为笔记，不改变课表和课时。"}
      actions={
        <nav aria-label="导入方式" className="flex gap-5 border-b border-rule">
          {modes.map(({ id, href, label }) => (
            <Link key={id} href={href}
              aria-current={id === mode ? "page" : undefined}
              aria-disabled={busy || undefined}
              onNavigate={event => {
                if (busy || id === mode || (dirty && !window.confirm("切换方式会清空未保存的内容，确定切换吗？"))) {
                  event.preventDefault();
                }
              }}
              className="-mb-px inline-flex min-h-11 items-center border-b-2 border-transparent px-1 font-medium text-ink-2 transition-colors duration-150 hover:text-brand aria-[current=page]:border-brand aria-[current=page]:font-semibold aria-[current=page]:text-brand aria-disabled:cursor-wait">
              {label}
            </Link>
          ))}
        </nav>
      }
    />
  );
}
