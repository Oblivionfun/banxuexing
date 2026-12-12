import Link from "next/link";
import { notFound } from "next/navigation";
import { publishCourseware } from "@/app/admin/courseware-actions";
import { ActionButton } from "@/components/admin/buttons";
import { PageHeader } from "@/components/admin/page-header";
import { CoursewareReader } from "@/components/site/courseware-reader";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { classroomConfig } from "@/lib/env";
import { getCourseware } from "@/lib/queries";
import { todayKey } from "@/lib/time";
import { ReviewForm } from "./review-form";
import { Classroom } from "./classroom";

export const metadata = { title: "课件详情" };

export default async function Detail({ params }: PageProps<"/admin/courseware/[id]">) {
  await requireAdmin();
  const row = getCourseware(Number((await params).id), true);
  if (!row) notFound();
  const { id, deck, published } = row;
  const questions = deck.pages.flatMap((p, page) => p.answer ? [{ page, heading: p.heading }] : []);
  return <div className="wrap-anywhere">
    <PageHeader title={deck.title} back={{ href: "/admin/courseware#saved", label: "返回课件列表" }}
      description={published ? "已发布到学习档案 · 资料" : "已保存，仅教务可见"}
      actions={<>
        <Button asChild><a href={`/api/courseware/${id}`}>下载 PPTX</a></Button>
        <Button asChild variant="outline"><Link href={`/admin/courseware?copy=${id}`}>另存修订版</Link></Button>
      </>} />
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <aside className="min-w-0 space-y-5 lg:order-last">
        <section className="space-y-3 rounded-lg border border-rule bg-surface p-5">
          <h2 className="text-lg font-semibold">学习档案</h2>
          <p className="text-ink-2">发布后，持查看链接的家长和老师可查看讲解、自测并下载课件。修订后请手动撤回旧版。</p>
          {published && <Link className="block py-3 font-medium text-brand" href={`/materials/courseware/${id}`}>查看发布效果 →</Link>}
          <ActionButton size="default" action={publishCourseware.bind(null, { id, published: !published, confirm: true })}
            confirm={published ? { title: "撤回课件？", description: "原链接会失效，已下载的文件仍保留在接收者设备上。", confirmText: "确认撤回" } :
              { title: "发布到资料页？", description: "请确认题目、答案与讲解均可供持查看链接的人阅读和下载。", confirmText: "确认发布" }}>
            {published ? "撤回课件" : "发布到学习档案"}
          </ActionButton>
        </section>
        {row.lessonId > 0 && <Link className="block py-3 text-brand" href={`/admin/lessons/${row.lessonId}`}>返回关联课程</Link>}
        {published && questions.length > 0 && <ReviewForm id={id} questions={questions} today={todayKey()} />}
        <Classroom id={id} mode={classroomConfig()?.mode} hasJob={!!row.jobId} />
      </aside>
      <div className="min-w-0 lg:col-span-2"><CoursewareReader deck={deck} /></div>
    </div>
  </div>;
}
