import {
  BookOpen, BookOpenCheck, CalendarDays, ChartNoAxesCombined, ClipboardCheck, ContactRound,
  FileUp, FolderOpen, GraduationCap, MessagesSquare, Presentation, Settings, Trash2, UsersRound,
  type LucideIcon,
} from "lucide-react";

type AdminLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** 手机底栏之外的入口，在「更多」里说明用途。 */
  more?: string;
};

export const adminGroups: { title: string; links: AdminLink[] }[] = [
  { title: "日常处理", links: [
    { href: "/admin", label: "今日待办", icon: ClipboardCheck },
    { href: "/admin/insights", label: "学情中心", icon: ChartNoAxesCombined, more: "查看分科进展、测评与跟进" },
    { href: "/admin/import", label: "导入群消息", icon: MessagesSquare, more: "识别一条消息，或批量补录多节课的反馈" },
  ] },
  { title: "教学与资料", links: [
    { href: "/admin/lessons", label: "课程与纪要", icon: CalendarDays },
    { href: "/admin/exams", label: "AI 出题", icon: BookOpenCheck, more: "拆解习题，生成专项卷" },
    { href: "/admin/courseware", label: "备课与课件", icon: Presentation, more: "制作 PPTX，发布讲解和自测" },
    { href: "/admin/upload", label: "上传资料", icon: FileUp },
    { href: "/admin/materials", label: "资料册", icon: FolderOpen },
    { href: "/materials/review", label: "学习报告", icon: BookOpen, more: "查看学习回顾和全年陪伴方案" },
  ] },
  { title: "管理", links: [
    { href: "/admin/subjects", label: "科目与老师", icon: GraduationCap, more: "管理科目、任课老师和课程设置" },
    { href: "/admin/teachers", label: "师资库", icon: ContactRound, more: "管理家教与专职老师的简历" },
    { href: "/admin/requests", label: "演示预约", icon: UsersRound, more: "查看机构预约和联系进度" },
    { href: "/admin/settings", label: "设置", icon: Settings, more: "学生称呼、年级和查看链接" },
    { href: "/admin/trash", label: "回收站", icon: Trash2, more: "找回误删的课程、资料和文件" },
  ] },
];
