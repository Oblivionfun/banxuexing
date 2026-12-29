import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { ReturnLink } from "@/components/site/reading-flow";
import { AssignmentList, RedPenHeading } from "@/components/site/red-pen";
import { SubjectTag } from "@/components/subject-mark";
import { listGroupAssignments, listPastLessons, listSubjects } from "@/lib/queries";
import { todayKey, weekdayName } from "@/lib/time";

export const metadata = { title: "历次作业与准备" };

function GroupAssignments({ items, hasLessons }: {
  items: ReturnType<typeof listGroupAssignments>;
  hasLessons: boolean;
}) {
  const hues = new Map(listSubjects().map(subject => [subject.name, subject.hue]));
  const dates = Map.groupBy(items, item => item.day);

  return <section id="group-assignments" className="mt-5">
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
      <RedPenHeading>群作业</RedPenHeading>
      {hasLessons && <Link href="#lesson-assignments" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline">
        查看随课作业<ChevronDown aria-hidden className="size-4" />
      </Link>}
    </div>
    <div className="mt-3 divide-y divide-rule rounded-lg border border-rule bg-surface px-4 sm:px-7">
      {Array.from(dates, ([day, tasks], index) => <details key={day} open={index === 0} className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <time dateTime={day} className="tabular flex-1 font-semibold">{day} {weekdayName(day)}</time>
          <span className="tabular text-sm text-ink-2">{tasks.length} 项</span>
          <ChevronDown aria-hidden className="size-4 shrink-0 text-brand transition-transform duration-150 group-open:rotate-180" />
        </summary>
        <dl className="space-y-2 pb-5">
          {Array.from(Map.groupBy(tasks, task => task.subject), ([subject, entries]) => {
            const hue = hues.get(subject);
            return <div key={subject} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2">
              <dt className="pt-0.5 text-sm font-medium text-ink-2 wrap-anywhere">
                {hue === undefined ? subject || "未分科" : <SubjectTag name={subject} hue={hue} />}
              </dt>
              <dd>
                <ul className="notebook leading-8">
                  {entries.map(entry => <li key={entry.id} className="whitespace-pre-line wrap-anywhere">
                    {entry.text}
                    {entry.due && <time dateTime={entry.due} className="tabular ml-2 inline-block text-sm font-medium text-mark">
                      截止 {entry.due}
                    </time>}
                  </li>)}
                </ul>
              </dd>
            </div>;
          })}
        </dl>
      </details>)}
    </div>
  </section>;
}

export default function AssignmentsPage() {
  const items = listGroupAssignments();
  const rows = listPastLessons(todayKey())
    .filter(row => row.status === "done" && (row.homework.trim() || row.prep.trim()));
  return <div className="mx-auto max-w-3xl">
    <ReturnLink href="/" label="今天" />
    <h1 className="text-2xl font-semibold">历次作业与准备</h1>
    {!!items.length && <GroupAssignments items={items} hasLessons={!!rows.length} />}
    {!!items.length && !!rows.length && <h2 id="lesson-assignments" className="mt-8 text-lg font-semibold">随课作业与准备</h2>}
    {(!items.length || !!rows.length) && <p className="mt-2 text-ink-2">按上课日期排列，记录老师当时的要求。{!rows.length && "还没有单独记录的作业或下节准备。"}</p>}
    {!!rows.length && <ol className="mt-5 divide-y divide-rule rounded-lg bg-surface px-5 sm:px-7">
      {rows.map(row => <li key={row.id} className="py-4">
        <Link href={`/lessons/${row.id}`} className="flex min-h-11 flex-wrap items-center gap-2 font-medium">
          <SubjectTag name={row.subject.name} hue={row.subject.hue} />
          <span className="tabular text-sm text-ink-2">{row.date} {row.startTime}</span>
          <span className="min-w-0 flex-1 truncate">{row.topic}</span>
          <ChevronRight className="size-4 text-brand" />
        </Link>
        <AssignmentList homework={row.homework} prep={row.prep} className="mt-2" />
      </li>)}
    </ol>}
  </div>;
}
