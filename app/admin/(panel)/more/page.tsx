import type { Metadata } from "next";
import Link from "next/link";
import {
  Presentation,
  BookOpenCheck,
  ChartNoAxesCombined,
  ContactRound,
  FileStack,
  CalendarClock,
  CalendarCheck,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  MessageSquareText,
  Settings,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "更多" };

const ITEMS = [
  { href: "/admin/insights", label: "学情中心", description: "核对进展、测评与教务跟进", icon: ChartNoAxesCombined },
  { href: "/admin/exams", label: "AI 备考", description: "从已学内容拆解习题、组合专项卷", icon: BookOpenCheck },
  { href: "/admin/history", label: "历史补录", description: "批量整理课程反馈、笔记与照片", icon: FileStack },
  { href: "/admin/teachers", label: "师资库", description: "管理家教与专职老师的简历", icon: ContactRound },
  { href: "/admin/inbox", label: "待确认箱", description: "处理企微消息和会议转写", icon: MessageSquareText },
  { href: "/materials/review", label: "学习报告", description: "21 天学习回顾和全年陪伴方案", icon: GraduationCap },
  { href: "/admin/courseware", label: "备课与课件", description: "制作 PPTX，发布讲解和自测", icon: Presentation },
  {
    href: "/admin/requests",
    label: "演示预约",
    description: "查看机构预约和联系进度",
    icon: CalendarCheck,
  },
  {
    href: "/admin/import",
    label: "导入群消息",
    description: "粘贴老师的消息，识别成课程或纪要草稿",
    icon: MessageSquareText,
  },
  {
    href: "/admin/subjects",
    label: "科目与老师",
    description: "老师称呼、科目说明和老师介绍",
    icon: GraduationCap,
  },
  {
    href: "/admin/scheduling",
    label: "排课助手",
    description: "看空档时间，安排下一节课",
    icon: CalendarClock,
  },
  {
    href: "/admin/trash",
    label: "回收站",
    description: "找回误删的课程、资料和文件",
    icon: Trash2,
  },
  {
    href: "/admin/settings",
    label: "设置",
    description: "学生称呼、年级和查看链接",
    icon: Settings,
  },
] as const;

export default function MorePage() {
  return (
    <>
      <PageHeader title="更多" description="管理端的其他入口。" />

      <ul className="divide-y divide-rule overflow-hidden rounded-lg border border-rule bg-surface">
        {ITEMS.map(({ href, label, description, icon: Icon }) => (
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
                <span className="mt-0.5 block text-sm text-ink-3">{description}</span>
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
