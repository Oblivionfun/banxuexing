import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ReturnLink } from "@/components/site/reading-flow";
import { AssignmentList } from "@/components/site/red-pen";
import { SubjectTag } from "@/components/subject-mark";
import { listPastLessons } from "@/lib/queries";
import { todayKey } from "@/lib/time";

export const metadata = { title: "历次作业与准备" };

export default function AssignmentsPage() {
  const rows = listPastLessons(todayKey())
    .filter(row => row.status === "done" && (row.homework.trim() || row.prep.trim()));
  return <div className="mx-auto max-w-3xl">
    <ReturnLink href="/" label="今天" />
    <h1 className="text-2xl font-semibold">历次作业与准备</h1>
    <p className="mt-2 text-ink-2">按上课日期排列，记录老师当时的要求。{!rows.length && "还没有单独记录的作业或下节准备。"}</p>
    <ol className="mt-5 divide-y divide-rule rounded-lg bg-surface px-5 sm:px-7">
      {rows.map(row => <li key={row.id} className="py-4">
        <Link href={`/lessons/${row.id}`} className="flex min-h-11 flex-wrap items-center gap-2 font-medium">
          <SubjectTag name={row.subject.name} hue={row.subject.hue} />
          <span className="tabular text-sm text-ink-2">{row.date} {row.startTime}</span>
          <span className="min-w-0 flex-1 truncate">{row.topic}</span>
          <ChevronRight className="size-4 text-brand" />
        </Link>
        <AssignmentList homework={row.homework} prep={row.prep} className="mt-2" />
      </li>)}
    </ol>
  </div>;
}
