import Link from "next/link";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { listCourseware, listExams, materialIndex, listSubjects } from "@/lib/queries";
import { dateKeyOf, formatMonthDay } from "@/lib/time";
import { Library } from "./library";

export const metadata = { title: "资料" };

export default function MaterialsPage() {
  const items = materialIndex().map(({ updated, ...item }) => ({
    ...item, date: formatMonthDay(dateKeyOf(new Date(updated))),
  }));
  const subjects = listSubjects().filter(subject => items.some(item => item.subjectId === subject.id))
    .map(({ id, slug, name, hue }) => ({ id, slug, name, hue }));
  const decks = listCourseware().map(({ id, title }) => ({ id, title }));
  const exams = listExams();

  return <>
    <header className="mb-5 flex items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold sm:text-3xl">资料</h1>
      <Link className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline" href="/materials/review">
        <BookOpen className="size-4" />学习回顾与方案<ArrowUpRight className="size-4" />
      </Link>
    </header>
    {exams.length>0&&<section className="mb-6 rounded-lg border border-rule bg-surface px-4 py-3">
      <h2 className="mb-2 font-semibold text-brand">专项练习</h2>
      <ul className="divide-y divide-rule">{exams.map(e=><li key={e.id}>
        <Link href={"/materials/exams/"+e.id} className="flex min-h-11 items-center justify-between gap-4 py-2">
          <span className="wrap-anywhere">{e.title}</span>
          <span className="shrink-0 text-sm text-brand">{e.access==="solutions"?"含解析":"学生卷"} →</span>
        </Link>
      </li>)}</ul>
    </section>}
    <Library items={items} subjects={subjects} decks={decks} />
  </>;
}
