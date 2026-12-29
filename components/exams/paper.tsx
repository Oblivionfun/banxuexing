"use client";
import { useState, type ReactNode } from "react";
import { Printer } from "lucide-react";
import type { Paper } from "@/lib/exam";
import { Button } from "@/components/ui/button";
import { MathText } from "./math";
import "./paper.css";

export function PaperReader({ paper, edit, titleEditor, scopeEditor }: {
  paper: Paper;
  edit?: (index: number) => ReactNode;
  titleEditor?: ReactNode;
  scopeEditor?: ReactNode;
}) {
  const [answers, setAnswers] = useState(false);
  const hasAnswers = paper.questions.every((q) => q.answer && q.solution);
  const show = hasAnswers && answers;
  return (
    <section className="min-w-0" aria-label="试卷阅读">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex gap-1 rounded-lg border border-rule bg-surface p-1">
          <Button variant={show ? "ghost" : "default"} aria-pressed={!show} onClick={() => setAnswers(false)}>
            学生卷
          </Button>
          {hasAnswers && (
            <Button variant={show ? "default" : "ghost"} aria-pressed={show} onClick={() => setAnswers(true)}>
              答案与解析
            </Button>
          )}
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            await document.fonts.ready;
            window.print();
          }}
        >
          <Printer />
          打印 / 存为 PDF
        </Button>
      </div>
      <article
        className={
          "exam-print rounded-xl border border-rule bg-surface px-4 py-5 sm:px-9 sm:py-8 " +
          (show ? "exam-solutions" : "exam-sheet")
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-brand pb-3 text-sm font-semibold text-brand">
          <span>伴学星　/　专项训练</span>
          <span>
            {show ? "参考答案与评分要点" : "学生卷"}　·　{paper.level}版
          </span>
        </div>
        {titleEditor}
        <h2 className={"mt-5 text-center text-xl font-semibold wrap-anywhere sm:text-2xl" + (titleEditor ? " hidden print:block" : "")}>{paper.title}</h2>
        <p className="mt-2 text-center text-sm text-ink-2">
          满分 100 分　 /　 建议用时 {paper.minutes} 分钟　 /　 共 {paper.questions.length} 题
        </p>
        {!show && (
          <>
            {scopeEditor}
            <p className={"mt-4 text-sm text-ink-2 wrap-anywhere" + (scopeEditor ? " hidden print:block" : "")}>{paper.scope}</p>
            <p className="mt-4 flex flex-wrap justify-between gap-3 border-b border-rule pb-4 text-sm">
              {["姓名", "班级", "得分"].map((name) => (
                <span key={name}>
                  {name} <span className="inline-block w-20 border-b border-ink-3" />
                </span>
              ))}
            </p>
          </>
        )}
        {paper.questions.map((q, i) => {
          const heading = i === 0 ? "一、单项选择题" : i === 8 ? "二、填空题" : i === 12 ? "三、解答题" : "";
          const pageBreak = show ? i === 12 : i === 6 || i === 13;
          return (
            <section
              key={i}
              id={edit ? "question-" + (i + 1) : undefined}
              className={
                "exam-item min-w-0 " + (pageBreak ? "exam-break " : "") + (q.kind === "long" ? "exam-long" : "")
              }
            >
              {heading && (
                <h3 className="mb-4 flex flex-wrap items-baseline gap-x-3 text-lg font-semibold text-brand">
                  {heading}
                  <span className="text-sm font-medium text-ink-2">
                    每题 {q.points} 分，共 {i === 8 ? 20 : 40} 分
                  </span>
                </h3>
              )}
              <div className="grid min-w-0 grid-cols-[1.65rem_minmax(0,1fr)] gap-1">
                <span className="tabular font-semibold text-brand">{i + 1}.</span>
                <div className="min-w-0">
                  {show ? (
                    <>
                      <p className="font-medium">
                        <MathText text={q.answer ?? ""} />
                      </p>
                      <div className="mt-1 text-ink-2">
                        <MathText text={q.solution ?? ""} />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <MathText text={q.stem} />
                        {q.kind === "choice" ? (
                          "　（　　）"
                        ) : q.kind === "blank" ? (
                          <span className="mx-2 inline-block w-28 border-b border-ink-2" />
                        ) : null}
                      </div>
                      {q.options.length > 0 && (
                        <ol className="exam-options mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
                          {q.options.map((o, j) => (
                            <li key={j}>
                              <span className="mr-2 font-medium text-ink-2">{"ABCD"[j]}.</span>
                              <MathText text={o} />
                            </li>
                          ))}
                        </ol>
                      )}
                      {q.kind === "long" && <div className="exam-space" />}
                    </>
                  )}
                  {edit && <div className="exam-no-print">{edit(i)}</div>}
                </div>
              </div>
            </section>
          );
        })}
      </article>
    </section>
  );
}
