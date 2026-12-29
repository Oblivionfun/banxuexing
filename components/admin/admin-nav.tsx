"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen, CalendarDays, CalendarRange, ClipboardCheck, FileUp, FolderOpen, GraduationCap, ChartNoAxesCombined,
  Inbox, MessagesSquare, Presentation, Settings, Trash2, UsersRound, BookOpenCheck, FileStack, ContactRound,
} from "lucide-react";
import { cn } from "cn";

const GROUPS = [
  { title: "日常处理", links: [
    ["/admin", "今日待办", ClipboardCheck], ["/admin/insights", "学情中心", ChartNoAxesCombined],
    ["/admin/inbox", "待确认箱", Inbox],
    ["/admin/import", "导入群消息", MessagesSquare],
    ["/admin/history", "历史补录", FileStack],
  ] },
  { title: "教学安排", links: [
    ["/admin/lessons", "课程与纪要", CalendarDays], ["/admin/scheduling", "排课助手", CalendarRange],
    ["/admin/exams", "AI 备考", BookOpenCheck],
    ["/admin/courseware", "备课与课件", Presentation], ["/admin/upload", "上传资料", FileUp],
    ["/admin/materials", "资料册", FolderOpen], ["/materials/review", "学习报告", BookOpen],
  ] },
  { title: "管理", links: [
    ["/admin/requests", "演示预约", UsersRound], ["/admin/subjects", "科目与老师", GraduationCap],
    ["/admin/teachers", "师资库", ContactRound],
    ["/admin/settings", "设置", Settings], ["/admin/trash", "回收站", Trash2],
  ] },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return <nav aria-label="管理导航"
    className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] hidden max-h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] self-start overflow-y-auto py-5 pr-4 xl:block">
    {GROUPS.map(({ title, links }) => <div key={title} className="mb-4 last:mb-0">
      <h2 className="mb-1 px-3 text-sm font-medium text-ink-3">{title}</h2>
      {links.map(([href, label, Icon]) => {
        const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={cn("flex min-h-11 items-center gap-3 rounded-md px-3 transition-colors duration-150",
            active ? "bg-brand-tint font-semibold text-brand" : "text-ink-2 hover:bg-secondary hover:text-ink")}>
          <Icon className="size-4" aria-hidden />{label}
        </Link>;
      })}
    </div>)}
  </nav>;
}
