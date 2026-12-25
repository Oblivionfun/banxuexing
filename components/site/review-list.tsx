import { practiceToReview } from "@/lib/study";
import Link from "next/link";
import { listPractice } from "@/lib/queries";

export function ReviewList({ lessonId, subjectId, deckId, home }: { lessonId?: number; subjectId?: number; deckId?: number; home?: boolean }) {
  const rows = listPractice().filter(row => (!lessonId || row.lessonId === lessonId) &&
    (!subjectId || row.subjectId === subjectId) && (!deckId || row.deckId === deckId));
  const visible = home ? practiceToReview(rows) : rows;
  if (!visible.length) return null;
  return <section className="my-6 rounded-lg border border-rule bg-surface p-5">
    <h2 className="text-lg font-semibold">{home ? "继续复习" : deckId ? "复测记录" : "本课讲解与复习"}</h2>
    {visible.map(row => <div className="mt-3 border-t border-rule pt-3" key={row.deckId + "-" + row.page}>
      <Link className="flex min-h-11 items-center py-1 font-medium text-brand wrap-anywhere"
        href={`/materials/courseware/${row.deckId}${row.page >= 0 ? "#page-" + row.page : ""}`}>
        {row.title}{row.heading && " · " + row.heading}
      </Link>
      {row.page >= 0 && <p className="text-sm text-ink-2 wrap-anywhere">
        {row.date ? row.date + (row.correct ? " 已答对" : " 需再练") : "待复测"} {row.note}
      </p>}
    </div>)}
    {home && <Link className="mt-3 inline-block py-2 text-brand" href="/materials?view=decks">查看全部课件</Link>}
  </section>;
}
