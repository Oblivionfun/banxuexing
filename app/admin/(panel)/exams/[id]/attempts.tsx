import Link from "next/link";
import { AssessmentEditor } from "@/components/admin/assessment-editor";
import { focusTopics, markPaper, scoreChange } from "@/lib/assessment";
import { listExamAttempts, listSubjects } from "@/lib/queries";
import type { Paper } from "@/lib/exam";
import { todayKey } from "@/lib/time";

export function Attempts({ id, paper }: { id: number; paper: Paper }) {
  const attempts = listExamAttempts(id).map((a) => ({ ...a, marks: markPaper(paper, JSON.parse(a.scores)) }));
  const subjects = listSubjects().map(({ id, name, slug }) => ({ id, name, slug }));
  const subject =
    subjects.find((s) => s.id === attempts[0]?.subjectId) ??
    (paper.engine !== "ai" ? subjects.find((s) => s.slug === "math") : undefined);
  const title = subject?.name ?? "本卷";
  const editor = {
    subjects,
    selected: subject?.id,
    today: todayKey(),
    exam: { id, questions: paper.questions.map(({ topic, points }) => ({ topic, points })) },
  };
  return (
    <section
      id="scores"
      className="mx-auto mb-6 max-w-4xl scroll-mt-20 rounded-xl border border-rule bg-surface px-4 py-3 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          测评记录　<span className="text-sm font-medium text-ink-2">仅教务可见</span>
        </h2>
        <Link
          className="inline-flex min-h-11 items-center text-sm font-medium text-brand"
          href={subject ? "/admin/insights?subject=" + subject.id : "/admin/insights"}
        >
          查看学情中心 →
        </Link>
      </div>
      <AssessmentEditor {...editor} />
      {attempts.length > 0 && (
        <div className="divide-y divide-rule border-t border-rule">
          {attempts.map((a, i) => {
            const focus = focusTopics(a.marks);
            const previous = attempts[i + 1];
            const { restored, repeated } = scoreChange(a.marks, previous?.marks ?? []);
            return (
              <details key={a.id + "-" + a.revision} open={i === 0} className="py-2">
                <summary className="min-h-11 cursor-pointer py-2 tabular">
                  {a.date}　{title}　
                  <strong>
                    {a.earned} / {a.possible} 分
                  </strong>
                  　{focus.length ? "失分 " + a.marks.filter((m) => m.score < m.max).length + " 题" : "本次满分"}
                </summary>
                <div className="text-sm leading-loose">
                  {previous && (
                    <p className="text-ink-2">
                      上次同卷 {previous.earned} 分。
                      {restored.length ? "第 " + restored.join("、") + " 题本次已得满分。" : ""}
                      {repeated.length ? "第 " + repeated.join("、") + " 题连续两次失分。" : ""}
                    </p>
                  )}
                  {focus.map((f) => (
                    <p key={f.topic} className="wrap-anywhere">
                      <b>{f.topic}</b>　失 {f.lost} 分　·　第 {f.numbers.join("、")} 题
                    </p>
                  ))}
                  {a.note && <p className="mt-2 whitespace-pre-wrap text-ink-2 wrap-anywhere">{a.note}</p>}
                  {focus.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-5 font-medium text-brand">
                      <Link className="inline-flex min-h-11 items-center" href={"/admin/exams?attempt=" + a.id}>
                        按失分题再练 →
                      </Link>
                      <Link
                        className="inline-flex min-h-11 items-center"
                        href={"/admin/courseware?attempt=" + a.id}
                      >
                        用失分题备课 →
                      </Link>
                    </div>
                  )}
                </div>
                <AssessmentEditor {...editor} row={a} />
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
