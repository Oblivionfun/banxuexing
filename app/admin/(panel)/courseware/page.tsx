import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { requireAdmin } from "@/lib/auth";
import { prepareSource } from "@/lib/courseware";
import { isAiConfigured } from "@/lib/env";
import { getCourseware, getInboxItem, getLesson, getStudent, listAllLessons, listCourseware } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import { CoursewareEditor } from "./editor";

export const metadata = { title: "AI 备课" };

export default async function CoursewarePage({ searchParams }: PageProps<"/admin/courseware">) {
  await requireAdmin();
  const { lesson, copy, item } = await searchParams;
  const message = item ? getInboxItem(Number(item)) : undefined;
  if (item && !message) notFound();
  const previous = copy ? getCourseware(Number(copy), true) : undefined;
  const selected = lesson && Number.isSafeInteger(Number(lesson)) ? getLesson(Number(lesson))?.lesson : undefined;
  if ((copy && !previous) || (lesson && !selected)) notFound();
  const lessons = listAllLessons().filter((l) => l.status !== "cancelled");
  const student = getStudent();
  const saved = listCourseware(true);
  return (
    <>
      <PageHeader title="AI 备课" description="把课堂材料做成可编辑的 PPTX 和手机自测。保存后仅教务可见。"
        actions={saved.length ? <a className="py-3 font-medium text-brand" href="#saved">已保存的课件 · {saved.length} ↓</a> : null} />
      <CoursewareEditor key={`${lesson}-${copy}-${item}`} initial={previous?.deck} ai={isAiConfigured()}
        lessons={lessons.map((l) => ({ id: l.id, label: `${l.date} · ${l.subject.name} ${prepareSource(l.topic, [student.name, l.subject.teacherName])}` }))}
        selected={selected?.id ?? (previous?.lessonId || undefined)}
        source={message ? prepareSource(message.body, [student.name]) : selected ? prepareSource([selected.topic, selected.summaryMd, selected.planMd, selected.homework].filter(Boolean).join("\n"), [student.name, selected.subject.teacherName]) : ""} />
      <section id="saved" className="mt-10 scroll-mt-6">
        <h2 className="mb-3 text-lg font-semibold">已保存的课件</h2>
        {!saved.length && <p className="text-ink-2">核对并保存第一份课件后，就能在这里下载或发布。</p>}
        {saved.map(({ id, title, createdAt, published }) => (
          <Link key={id} href={`/admin/courseware/${id}`}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-rule py-4 hover:bg-brand-tint">
            <span className="font-medium text-brand wrap-anywhere">{title}</span>
            <span className="text-sm text-ink-2">{published ? "已发布" : "仅教务"} · {formatDateTime(createdAt)} →</span>
          </Link>
        ))}
      </section>
    </>
  );
}
