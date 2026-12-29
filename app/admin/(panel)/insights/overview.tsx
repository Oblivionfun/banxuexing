import Link from "next/link";
import { ArrowRight, ChevronRight, NotebookPen } from "lucide-react";
import { SubjectTag } from "@/components/subject-mark";
import { insightLink, type Snapshot, type StudyWindow, type StudySubject, type Evidence } from "@/lib/insights";
import { focusTopics } from "@/lib/assessment";

const linkStyle = "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline";
type Props = { scope: StudyWindow; snapshot: Snapshot; subjects: StudySubject[] };

export function Priorities({ snapshot, subjects, scope }: Props) {
  const { taught, missing, tests, pending, regained, priorLessons, unresolved, rows } = snapshot;
  const delta = taught.length - priorLessons;
  const metrics = [
    [
      "已上课程",
      taught.length,
      delta ? (delta > 0 ? "较上期多 " : "较上期少 ") + Math.abs(delta) + " 节" : "与上期持平",
      "#subjects",
    ],
    ["待补课堂反馈", missing.length, "已上课中缺少课堂小结", "#evidence"],
    ["有分数的测评", tests.length, "专项卷和校内考试", "#scores"],
    [
      "待复查题目",
      pending,
      regained ? "同卷重做已改对 " + regained + " 题" : "同卷、同题按末次结果",
      "#priorities",
    ],
  ] as const;
  return (
    <>
      {snapshot.recent.length > 0 && (
        <section
          aria-label="近期学习进度"
          className="mb-5 rounded-xl border border-rule bg-surface px-4 pt-3 pb-1 sm:px-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="text-lg font-semibold">近期学习进度</h2>
            <Link
              className={linkStyle}
              href={insightLink(scope, { source: snapshot.recent[0].key, anchor: "arrange" })}
            >
              据此跟进
              <ArrowRight className="size-4" />
            </Link>
          </div>
          <ol className="divide-y divide-rule">
            {snapshot.recent.map((row, i) => {
              const subject = subjects.find((s) => s.id === row.subjectId);
              return (
                <li key={row.key}>
                  <a href={"#record-" + row.key} className="group block py-3 wrap-anywhere">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                      {subject && <SubjectTag name={subject.name} hue={subject.hue} />}
                      <time>{row.date}</time>
                      <span>
                        {i ? "上次同科 · " : ""}
                        {row.kind}
                      </span>
                      <ChevronRight className="ml-auto size-4 text-brand" />
                    </div>
                    <h3 className="mt-2 font-semibold group-hover:underline">{row.title}</h3>
                    <p className={"mt-1 text-ink-2 " + (i ? "line-clamp-2" : "line-clamp-3")}>{row.detail}</p>
                  </a>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      <dl className="mb-6 grid grid-cols-2 gap-y-4 rounded-xl border border-rule bg-surface py-5 lg:grid-cols-4">
        {metrics.map(([label, n, context, anchor], i) => (
          <div
            key={label}
            className={"min-w-0 border-rule px-4 sm:px-6 " + (i % 2 ? "border-l" : i ? "lg:border-l" : "")}
          >
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd>
              <a
                className={
                  "tabular inline-flex min-h-11 items-center gap-2 text-3xl font-semibold hover:underline " +
                  ((i === 1 || i === 3) && n ? "text-warning" : "text-brand")
                }
                href={anchor}
              >
                {n}
                <ChevronRight aria-hidden className="size-4" />
              </a>
            </dd>
            <dd className="text-sm text-ink-2">{context}</dd>
          </div>
        ))}
      </dl>
      <section id="priorities" className="scroll-mt-24">
        <h2 className="mb-3 text-lg font-semibold">本期先看什么</h2>
        {unresolved.length > 0 ? (
          <div className="divide-y divide-rule rounded-xl border border-rule-strong bg-surface px-4 sm:px-5">
            {unresolved.map(({ row, description, action }) => {
              const subject = subjects.find((s) => s.id === row.subjectId);
              return (
                <article key={row.key} className="py-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                    {subject && <SubjectTag {...subject} />}
                    <span>
                      {row.date} · {row.kind}
                    </span>
                  </div>
                  <h3 className="mt-2 font-semibold wrap-anywhere">{row.title}</h3>
                  <p className="mt-1 wrap-anywhere">{description}</p>
                  <p className="mt-1 text-ink-2 wrap-anywhere">建议　{action}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-5">
                    <a className={linkStyle} href={"#record-" + row.key}>
                      核对依据
                    </a>
                    {subject && (
                      <Link
                        className={linkStyle}
                        href={insightLink(scope, { source: row.key, anchor: "arrange" })}
                      >
                        安排跟进
                      </Link>
                    )}
                    {row.assessment ? (
                      <Link className={linkStyle} href={"/admin/exams?attempt=" + row.sourceId}>
                        按失分题再练
                        <ArrowRight className="size-4" />
                      </Link>
                    ) : (
                      <Link className={linkStyle} href={row.href!}>
                        查看原题
                        <ArrowRight className="size-4" />
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl bg-brand-tint px-5 py-4">
            <h3 className="font-semibold text-brand">
              {!rows.length
                ? "本期还没有学习记录"
                : missing.length
                  ? "先补充课堂表现"
                  : !tests.some((t) => t.assessment?.examId) && !rows.some((r) => r.review)
                    ? "还缺逐题验证"
                    : "本期最近一次逐题记录均已得满分或通过"}
            </h3>
            <p className="mt-1 text-ink-2">
              {!rows.length
                ? "可补录老师反馈，或调整截止日查看以前的学习进度。"
                : missing.length
                  ? "有 " + missing.length + " 节课没有课堂小结。请老师补充学生独立完成的内容和下一次核对方法。"
                  : !tests.some((t) => t.assessment?.examId) && !rows.some((r) => r.review)
                    ? "课次、作业和总分只能说明学习过程和当次结果。建议选一道课内题，核对学生能否独立完成。"
                    : "建议换一道同类题复查迁移能力。该结果仅覆盖已登记的题目。"}
            </p>
            {!rows.length ? (
              <Link className={linkStyle} href="/admin/history">
                补录历史进度 →
              </Link>
            ) : missing.length ? (
              <Link className={linkStyle} href={missing[0].href!}>
                补最近一节课 →
              </Link>
            ) : (
              <Link className={linkStyle} href="/admin/exams">
                进入 AI 出题 →
              </Link>
            )}
          </div>
        )}
      </section>
    </>
  );
}

export function Subjects({ snapshot, scope }: Props) {
  const { breakdown, before, priorEnd } = snapshot;
  const top = Math.max(1, ...breakdown.flatMap((s) => [s.lessons, s.prior]));
  return (
    <section id="subjects" className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-lg font-semibold">分科进展</h2>
        <span className="flex items-center gap-2 text-sm text-ink-2">
          <span className="size-2 rounded-sm bg-brand" />
          本期课次
          <span className="ml-1 size-2 rounded-sm bg-rule-strong" />
          上期课次
        </span>
      </div>
      {breakdown.length ? (
        <ul className="divide-y divide-rule rounded-xl border border-rule bg-surface px-4 sm:px-5">
          {breakdown.map((s) => {
            const chosen = s.current
              .filter((e) => /^[LM]/.test(e.key))
              .slice(0, 12)
              .map((e) => e.key);
            return (
              <li key={s.id} className="py-4">
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
                  <div className="min-w-0">
                    <Link
                      className="inline-flex min-h-11 items-center gap-1"
                      href={insightLink(scope, { subjectId: s.id })}
                    >
                      <SubjectTag name={s.name} hue={s.hue} />
                      <ChevronRight className="size-4 text-ink-3" />
                    </Link>
                    {s.teacherName && <p className="text-sm text-ink-2 wrap-anywhere">{s.teacherName}</p>}
                  </div>
                  <div
                    className="tabular space-y-1 text-sm text-ink-2"
                    aria-label={s.name + "本期 " + s.lessons + " 节，上期 " + s.prior + " 节"}
                  >
                    {[s.lessons, s.prior].map((n, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-sm bg-paper">
                          <div
                            className={"h-full rounded-sm " + (i ? "bg-rule-strong" : "bg-brand")}
                            style={{ width: (100 * n) / top + "%" }}
                          />
                        </div>
                        <span className="w-8 text-right">{n}</span>
                      </div>
                    ))}
                  </div>
                  <div className="col-span-2 flex flex-wrap items-baseline gap-x-3 text-sm text-ink-2 sm:col-span-1 sm:block sm:text-right">
                    <p>{s.test ? "最近测评 " + s.test.earned + " / " + s.test.possible : "暂无分数"}</p>
                    {s.pending > 0 && <p className="font-medium text-warning">{s.pending} 题待复查</p>}
                  </div>
                </div>
                {s.feedback && (
                  <div className="mt-2 wrap-anywhere">
                    <a className="font-medium hover:underline" href={"#record-" + s.feedback.key}>
                      {s.feedback.title}
                    </a>
                    {s.feedback.detail && (
                      <p className="mt-1 line-clamp-2 text-sm text-ink-2">{s.feedback.detail}</p>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-x-5">
                  {chosen.length > 0 && (
                    <Link className={linkStyle} href={"/admin/exams?records=" + chosen.join(",")}>
                      用近期 {chosen.length} 份材料组卷
                    </Link>
                  )}
                  {s.feedback?.kind === "课堂" && (
                    <Link className={linkStyle} href={"/admin/courseware?lesson=" + s.feedback.sourceId}>
                      从这节课备课
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-ink-2">两个时段内均无已分科记录。</p>
      )}
      <p className="mt-2 text-sm text-ink-2">
        上期为 {before} 至 {priorEnd}。课次只统计已上课的排课记录，补录笔记和群消息单独列示。
      </p>
    </section>
  );
}

export function Timeline({ snapshot, subjects, scope }: Props) {
  const { rows, missing } = snapshot;
  return (
    <section id="evidence" className="scroll-mt-24">
      <h2 className="text-lg font-semibold">
        学习依据　<span className="text-sm font-medium text-ink-2">{rows.length} 条</span>
      </h2>
      <p className="mt-1 text-sm text-ink-2">记录按发生日排列。布置作业不代表已完成，课堂反馈保留老师的说法。</p>
      {!rows.length && <p className="mt-4 text-ink-2">本期暂无记录。</p>}
      {missing.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-x-5">
          {missing.map((m) => (
            <Link key={m.key} href={m.href!} className={linkStyle}>
              <NotebookPen className="size-4" />
              {m.date} · {subjects.find((s) => s.id === m.subjectId)?.name} 补反馈
            </Link>
          ))}
        </div>
      )}
      <ol className="mt-3 divide-y divide-rule border-y border-rule">
        {rows.map((row) => (
          <RecordRow
            key={row.key}
            row={row}
            scope={scope}
            subject={subjects.find((s) => s.id === row.subjectId)}
          />
        ))}
      </ol>
    </section>
  );
}
function RecordRow({ row, scope, subject }: { row: Evidence; scope: StudyWindow; subject?: StudySubject }) {
  return (
    <li
      id={"record-" + row.key}
      className="scroll-mt-24 py-4 wrap-anywhere target:rounded-md target:bg-brand-tint target:px-3"
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
        <time>{row.date}</time>
        {subject ? <SubjectTag {...subject} /> : <span>未分科</span>}
        <span>
          {row.kind}　{row.key}
        </span>
      </div>
      <h3 className="mt-2 font-semibold">{row.title}</h3>
      {row.detail && <p className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap text-ink-2">{row.detail}</p>}
      <div className="flex flex-wrap gap-x-5">
        {row.href && (
          <Link className={linkStyle} href={row.href}>
            查看{row.kind} →
          </Link>
        )}
        {subject && (
          <Link className={linkStyle} href={insightLink(scope, { source: row.key, anchor: "arrange" })}>
            据此跟进
          </Link>
        )}
        {!!row.assessment?.examId && focusTopics(row.assessment.marks).length > 0 && (
          <Link className={linkStyle} href={"/admin/courseware?attempt=" + row.sourceId}>
            用失分题备课 →
          </Link>
        )}
      </div>
    </li>
  );
}
