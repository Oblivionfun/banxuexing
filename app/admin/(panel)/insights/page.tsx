import { createHash } from "node:crypto";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssessmentEditor } from "@/components/admin/assessment-editor";
import { requireAdmin } from "@/lib/auth";
import { getStudent, listSubjects, listFollowUps } from "@/lib/queries";
import { todayKey, formatMonthDay } from "@/lib/time";
import { insightLink, studyWindow, suggestFollowUp } from "@/lib/insights";
import { insightData } from "@/lib/services/insights";
import { examCapabilities } from "@/lib/services/teaching-model";
import { FollowForm, CloseForm } from "./follow-up";
import { Brief } from "./brief";
import { Priorities, Subjects, Timeline } from "./overview";

export const metadata = { title: "学情中心" };
export default async function Insights({ searchParams }: PageProps<"/admin/insights">) {
  await requireAdmin();
  const { end, days, subject, from } = await searchParams;
  const today = todayKey();
  const scope = studyWindow(days, end, subject, today, listSubjects());
  const { subjects, snapshot, excerpts, assessments } = insightData(scope);
  // 依据在其他操作中被更正时，清除之前的勾选、授权和建议草稿。
  const excerptVersion = createHash("sha256").update(JSON.stringify(excerpts)).digest("hex");
  const student = getStudent();
  const cases = listFollowUps(scope.subjectId);
  const active = cases.filter((r) => !r.closedOn);
  const closed = cases
    .filter((r) => r.closedOn)
    .sort((a, b) => b.closedOn.localeCompare(a.closedOn) || b.id - a.id);
  const overdue = active.filter((r) => r.due < today).length;
  const selected = snapshot.rows.find((row) => row.key === from && row.subjectId);
  const seed = selected
    ? { subjectId: selected.subjectId, source: selected.key, ...suggestFollowUp(selected, snapshot) }
    : undefined;
  const props = { scope, snapshot, subjects };
  const filter = insightLink(scope);
  const subjectName = (id: number) => subjects.find((s) => s.id === id)?.name;
  const selection = scope.subjectId ? subjectName(scope.subjectId) : "全部科目";
  const hint = active.length
    ? overdue
      ? "逾期 " + overdue + " 项"
      : "最近到期 " + formatMonthDay(active[0].due)
    : "暂无待办";
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <span className="break-all">
              {student.name}
              {student.grade ? " · " + student.grade : ""}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-brand-tint px-2 py-1 font-medium text-brand">
              <LockKeyhole className="size-3.5" />
              机构内部
            </span>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold sm:text-3xl">学情中心</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <a href="#scores">录入成绩</a>
          </Button>
          <Button asChild>
            <a href="#follow">
              跟进 {active.length} 项<ArrowRight />
            </a>
          </Button>
        </div>
      </header>
      <form
        action="/admin/insights"
        method="get"
        className="my-5 flex min-w-0 flex-wrap items-end gap-x-3 gap-y-2 rounded-lg bg-secondary p-3"
        key={filter}
      >
        <label className="min-w-0 flex-1 basis-28 text-sm text-ink-2 sm:max-w-44">
          查看科目
          <select name="subject" className="field mt-1" defaultValue={scope.subjectId}>
            <option value={0}>全部科目</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 flex-1 basis-24 text-sm text-ink-2 sm:max-w-36">
          统计周期
          <select className="field mt-1" name="days" defaultValue={scope.days}>
            {[7, 21, 90].map((n) => (
              <option key={n} value={n}>
                {n} 天
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 flex-1 basis-40 text-sm text-ink-2 sm:max-w-52">
          截止日
          <input
            className="field mt-1 min-w-0 max-w-full"
            type="date"
            name="end"
            required
            min="1901-01-01"
            max={today}
            defaultValue={scope.end}
          />
        </label>
        <Button type="submit" variant="outline">
          查看
        </Button>
        <Link
          href="/admin/insights"
          className="inline-flex min-h-11 items-center px-1 text-sm font-medium text-brand"
        >
          重置
        </Link>
      </form>
      <nav
        aria-label="学情分区"
        className="mb-3 flex flex-wrap items-center gap-x-5 text-sm font-medium text-brand"
      >
        <span className="mr-auto text-ink-2">
          {selection}　{snapshot.start} 至 {snapshot.end}
        </span>
        <a className="inline-flex min-h-11 items-center" href="#subjects">
          分科进展
        </a>
        <a className="inline-flex min-h-11 items-center" href="#evidence">
          学习依据
        </a>
        <a className="inline-flex min-h-11 items-center" href="#brief">
          AI 建议
        </a>
      </nav>
      <div
        className="reading-enter grid min-w-0 items-start gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1.62fr)_minmax(21rem,1fr)]"
        key={filter}
      >
        <div className="min-w-0">
          <Priorities {...props} />
        </div>
        <aside
          aria-label="教务跟进"
          id="follow"
          className="min-w-0 scroll-mt-24 space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <section className="min-w-0 rounded-xl border border-rule-strong bg-surface px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-lg font-semibold">教务跟进 · {active.length}</h2>
              <span className={"text-sm font-medium " + (overdue ? "text-warning" : "text-ink-2")}>{hint}</span>
            </div>
            <p className="mt-1 text-sm text-ink-2">按科目显示全部跟进，不受上方日期限制。</p>
            <div id="arrange" className="scroll-mt-24">
              {from && !selected && (
                <p className="my-2 text-sm text-warning">原依据不在本期或已更新。请重新选择。</p>
              )}
              <FollowForm
                key={selected?.key ?? "new"}
                today={today}
                subjects={subjects}
                selected={scope.subjectId}
                seed={seed}
                expanded={!!seed}
              />
              {selected && (
                <Link href={filter + "#follow"} className="inline-flex min-h-11 items-center text-sm text-brand">
                  取消引用，返回跟进列表
                </Link>
              )}
            </div>
            {!active.length && (
              <p className="border-t border-rule pt-3 text-sm text-ink-2">
                从测评或课堂反馈点「据此跟进」，记录谁负责、何时复查。
              </p>
            )}
            {active.map((row) => (
              <article key={row.id + "-" + row.revision} className="border-t border-rule pt-3 pb-1 wrap-anywhere">
                <div className="flex flex-wrap justify-between gap-2 text-sm font-medium">
                  <span>
                    {subjectName(row.subjectId)} · {row.owner}
                  </span>
                  <time className={row.due <= today ? "text-warning" : "text-ink-2"}>
                    {row.due < today ? "已逾期 · " : row.due === today ? "今天 · " : ""}
                    {row.due}
                  </time>
                </div>
                <p className="mt-2 font-medium whitespace-pre-wrap">{row.action}</p>
                <p className="mt-2 text-sm whitespace-pre-wrap text-ink-2">{row.observation}</p>
                {row.source &&
                  (snapshot.rows.some((r) => r.key === row.source) ? (
                    <a
                      className="inline-flex min-h-11 items-center text-sm text-brand"
                      href={"#record-" + row.source}
                    >
                      依据 {row.source} →
                    </a>
                  ) : (
                    <p className="mt-1 text-sm text-ink-3">依据 {row.source} 不在当前范围或已变更</p>
                  ))}
                <CloseForm row={row} />
                <FollowForm row={row} subjects={subjects} today={today} />
              </article>
            ))}
            {closed.length > 0 && (
              <details className="border-t border-rule">
                <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-brand">
                  已跟进 · {closed.length}
                </summary>
                {closed.map((r) => (
                  <article key={r.id} className="space-y-1 border-t border-rule py-3 text-sm wrap-anywhere">
                    <p className="font-semibold">
                      {r.closedOn}　{subjectName(r.subjectId)} · {r.owner}
                    </p>
                    <p className="whitespace-pre-wrap text-ink-2">{r.observation}</p>
                    <p className="whitespace-pre-wrap">{r.action}</p>
                    <p className="whitespace-pre-wrap text-success">结果　{r.outcome}</p>
                  </article>
                ))}
              </details>
            )}
          </section>
          <Brief
            key={excerptVersion}
            scope={scope}
            subjects={subjects}
            today={today}
            items={excerpts}
            model={examCapabilities()}
          />
        </aside>
        <div className="min-w-0 space-y-8 lg:col-start-1">
          <Subjects {...props} />
          <section id="scores" className="scroll-mt-24 rounded-xl border border-rule bg-surface px-4 py-4 sm:px-5">
            <h2 className="text-lg font-semibold">测评记录</h2>
            <p className="mt-1 text-sm text-ink-2">保留每次考试的原始分值。不同试卷的难度与满分可能不同。</p>
            <AssessmentEditor selected={scope.subjectId} today={today} subjects={subjects} />
            <Link
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand"
              href="/admin/exams#saved"
            >
              去专项卷登记逐题成绩 →
            </Link>
            {assessments.map((a) => (
              <article
                className="scroll-mt-24 border-t border-rule py-3 wrap-anywhere"
                id={"score-" + a.id}
                key={a.id + "-" + a.revision}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="text-sm text-ink-2">
                    {a.date}　{subjectName(a.subjectId)} · {a.examId ? "专项卷" : "校内考试"}
                  </span>
                  <span className="tabular font-semibold text-brand">
                    {a.earned} / {a.possible} 分
                  </span>
                </div>
                <h3 className="font-medium">{a.title}</h3>
                {a.note && <p className="mt-1 text-sm whitespace-pre-wrap text-ink-2">{a.note}</p>}
                {a.examId ? (
                  <Link
                    className="inline-flex min-h-11 items-center text-sm font-medium text-brand"
                    href={"/admin/exams/" + a.examId + "#scores"}
                  >
                    逐题复盘 →
                  </Link>
                ) : (
                  <AssessmentEditor row={a} today={today} subjects={subjects} />
                )}
              </article>
            ))}
          </section>
          <Timeline {...props} />
        </div>
      </div>
    </>
  );
}
