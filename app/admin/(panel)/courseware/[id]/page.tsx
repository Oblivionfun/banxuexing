import Link from "next/link";
import { notFound } from "next/navigation";
import { publishCourseware } from "@/app/admin/courseware-actions";
import { ActionButton } from "@/components/admin/buttons";
import { PageHeader } from "@/components/admin/page-header";
import { CoursewareReader } from "@/components/site/courseware-reader";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { classroomConfig } from "@/lib/env";
import { getCourseware, getLesson } from "@/lib/queries";
import { slidePages } from "@/lib/courseware";
import { todayKey } from "@/lib/time";
import { ReviewForm } from "./review-form";
import { Classroom } from "./classroom";

export const metadata = { title: "课件详情" };

export default async function Detail({ params }: PageProps<"/admin/courseware/[id]">) {
  await requireAdmin();
  const row = getCourseware(Number((await params).id), true);
  if (!row) notFound();
  const { id, deck, published } = row;
  const lesson = row.lessonId ? getLesson(row.lessonId)?.lesson : undefined;
  const relation = lesson ? `${lesson.date} · ${lesson.subject.name} ${lesson.topic}` :
    row.lessonId ? "关联课程已删除" : "未关联课程";
  const questions = deck.pages.flatMap((p, page) => p.answer ? [{ page, heading: p.heading }] : []);
  const hasOriginal = deck.pages.some(page => page.wrong || page.cause);
  const audience = hasOriginal
    ? "持查看链接的人可阅读并下载全部内容，包括学生原答、错因与解析。"
    : "持查看链接的人可阅读并下载全部内容，包括题目与解析。";
  return <div className="wrap-anywhere">
    <PageHeader title={deck.title} back={{ href: "/admin/courseware#saved", label: "返回课件列表" }}
      description={<>
        <span className={published ? "font-medium text-success" : "font-medium text-ink"}>
          {published ? "已发布到学习档案 · 资料" : "已保存，仅教务可见"}
        </span>
        <span className="mt-1 block text-sm text-ink-2">版本 #{id} · PPTX {slidePages(deck).length} 页 · {questions.length} 道自测</span>
      </>}
      actions={<>
        <Button asChild><a href={`/api/courseware/${id}`}>下载 PPTX</a></Button>
        <Button asChild variant="outline"><Link href={`/admin/courseware?copy=${id}`}>另存修订版</Link></Button>
      </>} />
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <aside className="min-w-0 space-y-5 lg:order-last">
        <section className="space-y-3 rounded-lg border border-rule bg-surface p-5">
          <h2 className="text-lg font-semibold">发布范围</h2>
          {lesson ? <Link className="flex min-h-11 items-center text-brand hover:underline" href={`/admin/lessons/${row.lessonId}`}>
            {relation} →
          </Link> : <p className="text-sm text-ink-2">{relation}</p>}
          <p className="text-ink-2">{published ? "" : "发布后，"}{audience}</p>
          <p className="text-sm text-ink-2">每个版本单独发布。另存修订版后，原版仍需手动撤回。</p>
          {published && <Link className="block py-3 font-medium text-brand" href={`/materials/courseware/${id}`} target="_blank" rel="noopener noreferrer">查看发布效果 →</Link>}
          <ActionButton size="default" action={publishCourseware.bind(null, { id, published: !published, confirm: true })}
            confirm={published ? { title: `撤回版本 #${id}？`, description: "原链接会失效，已下载的文件仍保留在接收者设备上。其他版本不受影响。", confirmText: "确认撤回" } :
              { title: "发布到学习档案的资料页？", description: `《${deck.title}》版本 #${id}，${relation}。${audience}`, confirmText: "确认发布" }}>
            {published ? "撤回课件" : "发布到学习档案"}
          </ActionButton>
        </section>
        {published && questions.length > 0 && <ReviewForm id={id} questions={questions} today={todayKey()} />}
        <section className="space-y-3 rounded-lg border border-rule bg-surface p-5">
          <h2 className="text-lg font-semibold">带走这节课</h2>
          <p className="text-ink-2">将已核对的课件导入 OpenMAIC，或在浏览器里离线自测。</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><a href={`/api/courseware/${id}/openmaic`}>下载课堂包</a></Button>
            <Button asChild variant="outline"><a href={`/api/courseware/${id}/offline`}>下载离线课堂</a></Button>
          </div>
        </section>
        <Classroom id={id} mode={classroomConfig()?.mode} hasJob={!!row.jobId} />
      </aside>
      <div className="min-w-0 lg:col-span-2"><CoursewareReader deck={deck} /></div>
    </div>
  </div>;
}
