import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDown, ChevronRight, FileCheck2 } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth";
import { prepareSource } from "@/lib/courseware";
import { classroomConfig, isAiConfigured } from "@/lib/env";
import { getCourseware, getInboxItem, getStudent, listAllLessons, listCourseware } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { CoursewareEditor } from "./editor";
import { readLessonSource } from "./source-actions";
import { assessmentSource } from "@/lib/services/assessments";

export const metadata = { title: "备课与课件" };

export default async function CoursewarePage({ searchParams }: PageProps<"/admin/courseware">) {
  await requireAdmin();
  const { lesson, copy, item, attempt } = await searchParams;
  const practice=typeof attempt==="string"?assessmentSource(Number(attempt)):undefined;
  if(attempt!==undefined&&(!practice||lesson||item||copy))notFound();
  const message = item ? getInboxItem(Number(item)) : undefined;
  const previous = copy ? getCourseware(Number(copy), true) : undefined;
  if ((item && !message) || (copy && !previous)) notFound();
  const student = getStudent();
  const lessons = listAllLessons().filter(l => l.status !== "cancelled").map(l => ({
    id: l.id, label: `${l.date} · ${l.subject.name} ${prepareSource(l.topic, [student.name, l.subject.teacherName])}`,
  }));
  const selected = lesson ? Number(lesson) : previous?.lessonId;
  const extra = lesson || (selected && !lessons.some(l => l.id === selected))
    ? await readLessonSource(selected) : undefined;
  if (lesson && !extra?.lesson) notFound();
  if (extra?.lesson && !lessons.some(l => l.id === selected)) lessons.unshift(extra.lesson);
  const labels = new Map(lessons.map(l => [l.id, l.label]));
  const saved = listCourseware(true);
  const publishedCount = saved.filter(entry => entry.published).length;
  const ai = isAiConfigured();
  const classroom = classroomConfig()?.mode;
  return (
    <>
      <PageHeader title="备课与课件" description="排版、核对，再保存。发布到学习档案需要单独确认。"
        actions={<a className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand hover:underline" href="#saved">
          已保存 {saved.length} 份 · 仅教务 {saved.length - publishedCount} · 已发布 {publishedCount} <ArrowDown className="size-4" />
        </a>} />
      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-1 border-y border-rule py-3 text-sm text-ink-2">
        <span className="inline-flex items-center gap-2 font-medium text-brand">
          <FileCheck2 className="size-4" />本机排版 · 保存后可导出 PPTX
        </span>
        <span>站内模型起草 · {ai ? "已配置" : "未配置"}</span>
        <span>OpenMAIC 互动课堂 · {classroom === "local" ? "已配置同机服务" : classroom === "cloud" ? "已配置云服务" : "未配置"}</span>
      </div>
      {previous && <div className="mb-4 rounded-lg bg-brand-tint px-4 py-3 wrap-anywhere">
        正在修订 <Link href={`/admin/courseware/${previous.id}`} className="font-medium text-brand underline">
          #{previous.id} {previous.deck.title}
        </Link>。保存将新建一份课件。{previous.published ? "原版仍在学习档案中，替换时请另行撤回。" : "原版仍仅教务可见。"}
        {previous.lessonId > 0 && !labels.has(previous.lessonId) && "原关联课程已不存在，请重新选择。"}
      </div>}
      {practice&&<p className="mb-4 text-sm text-brand">已带入失分题。请按实际失分环节备课，核对后再生成讲解。</p>}
      <CoursewareEditor key={`${lesson}-${copy}-${item}-${attempt}`} initial={previous?.deck} ai={ai}
        lessons={lessons} selected={selected && labels.has(selected) ? selected : undefined}
        source={practice?.text ?? (message ? prepareSource(message.body, [student.name]) : lesson ? extra?.text ?? "" : "")} />
      <section id="saved" tabIndex={-1} className="mt-10 scroll-mt-24">
        <h2 className="mb-3 text-lg font-semibold">已保存的课件</h2>
        {!saved.length && <p className="text-ink-2">核对并保存第一份课件后，就能在这里下载或发布。</p>}
        {saved.map(({ id, title, createdAt, published, lessonId }) => (
          <Link key={id} href={`/admin/courseware/${id}`}
            className="flex items-center justify-between gap-3 border-t border-rule py-4 hover:bg-brand-tint">
            <span className="min-w-0 wrap-anywhere">
              <span className="font-medium text-brand">{title}</span>
              <span className="mt-1 block text-sm text-ink-2">
                #{id} · {formatDateTime(createdAt)} · {lessonId ? labels.get(lessonId) ?? `关联课程 #${lessonId}` : "未关联课程"}
              </span>
            </span>
            <span className={`inline-flex shrink-0 items-center gap-1 text-sm ${published ? "text-success" : "text-ink-2"}`}>
              {published ? "已发布" : "仅教务"} <ChevronRight className="size-4" />
            </span>
          </Link>
        ))}
      </section>
    </>
  );
}
