import Link from "next/link";
import { ArrowUpRight, BookOpen } from "lucide-react";
import { listCourseware, materialIndex, listSubjects } from "@/lib/queries";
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

  return <>
    <header className="mb-5 flex items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold sm:text-3xl">资料</h1>
      <Link className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline" href="/materials/review">
        <BookOpen className="size-4" />学习回顾与方案<ArrowUpRight className="size-4" />
      </Link>
    </header>
    <Library items={items} subjects={subjects} decks={decks} />
  </>;
}
