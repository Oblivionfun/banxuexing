"use client";
import { useState, useTransition } from "react";
import { ArrowUp, CheckCheck, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PaperReader } from "@/components/exams/paper";
import type { Exam, ExamQuestion } from "@/lib/exam";
import { confirmExam } from "@/app/admin/exam-actions";
import { Variant } from "./variant";
import type { Model } from "./generation";

function QuestionForm({ q, n, change }: { q: ExamQuestion; n: number; change: (q: ExamQuestion) => void }) {
  return (
    <details className="min-w-0 grow rounded-lg border border-transparent px-1 open:basis-full open:border-rule open:bg-paper/60 hover:bg-paper">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-brand">
        校对第 {n} 题　·　{q.topic}
      </summary>
      <div className="space-y-3 pb-4">
        <label className="block">
          题干
          <textarea
            className="field mt-1"
            rows={4}
            value={q.stem}
            maxLength={850}
            onChange={(e) => change({ ...q, stem: e.target.value })}
          />
        </label>
        {q.options.map((o, j) => (
          <label key={j} className="block">
            选项 {"ABCD"[j]}
            <input
              className="field mt-1"
              value={o}
              maxLength={180}
              onChange={(e) => change({ ...q, options: q.options.map((v, k) => (k === j ? e.target.value : v)) })}
            />
          </label>
        ))}
        {q.kind === "choice" ? (
          <label>
            正确选项
            <select className="field" value={q.answer} onChange={(e) => change({ ...q, answer: e.target.value })}>
              {["A", "B", "C", "D"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="block">
            答案
            <textarea
              className="field mt-1"
              rows={2}
              value={q.answer}
              maxLength={420}
              onChange={(e) => change({ ...q, answer: e.target.value })}
            />
          </label>
        )}
        <label className="block">
          解析
          <textarea
            className="field mt-1"
            rows={5}
            value={q.solution}
            maxLength={1200}
            onChange={(e) => change({ ...q, solution: e.target.value })}
          />
        </label>
        <p className="text-sm text-ink-2">行内公式用两个 $ 包裹，例如 $x^2$。改题后请同步更新答案与解析。</p>
      </div>
    </details>
  );
}

export function Draft({ initial, reason, model }: { initial: Exam; reason: string; model: Model }) {
  const [paper, set] = useState(initial);
  const [checked, confirm] = useState(false);
  const [error, report] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  function update(p: Exam) {
    confirm(false);
    report("");
    set(p);
  }
  function changeQuestion(index: number, question: ExamQuestion) {
    update({ ...paper, questions: paper.questions.map((q, i) => (i === index ? question : q)) });
  }
  function save() {
    start(async () => {
      try {
        const result = await confirmExam({ paper, confirm: checked });
        if (result.id) router.push("/admin/exams/" + result.id);
        else report(result.error ?? "保存失败");
      } catch {
        report("保存中断，请先在列表核实。");
      }
    });
  }
  return (
    <fieldset disabled={busy} className="mx-auto min-w-0 max-w-4xl space-y-5">
      <nav aria-label="校对导航" className="sticky top-14 z-10 flex items-center justify-between gap-2 border-y border-rule-strong bg-paper/95 text-sm font-medium backdrop-blur-sm">
        <a className="inline-flex min-h-11 items-center gap-1 text-ink-2 hover:text-brand" href="#source">
          <ArrowUp className="size-4" />材料
        </a>
        <div className="flex items-center gap-1 sm:gap-5">
          {["单选", "填空", "解答"].map((name, i) => (
            <a className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink-2 hover:text-brand"
              key={name} href={"#question-" + [1, 9, 13][i]}>
              {name}题
            </a>
          ))}
        </div>
        <a href="#save-exam" className="inline-flex min-h-11 items-center gap-1 text-brand">
          <CheckCheck className="hidden size-4 sm:block" />核对保存
        </a>
      </nav>
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">核对试卷</h2>
          <span className="text-sm text-ink-2">草稿 · 未保存</span>
        </div>
        <p className="mt-2 text-sm text-ink-2 wrap-anywhere">{reason}</p>
      </div>
      <PaperReader
        paper={paper}
        titleEditor={
          <label className="exam-no-print relative mt-4 block">
            <textarea aria-label="卷名" rows={1} maxLength={80} value={paper.title}
              className="block min-h-11 w-full resize-none rounded-lg border border-transparent px-7 py-1 text-center text-xl font-semibold transition-colors [field-sizing:content] hover:border-rule-strong focus:bg-paper sm:text-2xl"
              placeholder="填写卷名" onChange={(e) => update({ ...paper, title: e.target.value })} />
            <Pencil className="pointer-events-none absolute top-3 right-2 size-4 text-ink-3" aria-hidden />
          </label>
        }
        scopeEditor={
          <label className="exam-no-print relative mt-4 block">
            <textarea aria-label="考查范围" rows={2} maxLength={280} value={paper.scope}
              className="block min-h-11 w-full resize-y rounded-lg border border-transparent p-1 pr-8 text-base text-ink-2 transition-colors [field-sizing:content] hover:border-rule-strong focus:bg-paper"
              placeholder="填写考查范围" onChange={(e) => update({ ...paper, scope: e.target.value })} />
            <Pencil className="pointer-events-none absolute top-2 right-2 size-4 text-ink-3" aria-hidden />
          </label>
        }
        edit={(i) => (
          <div className="my-2 flex flex-wrap items-start gap-x-3 border-b border-rule">
            <QuestionForm n={i + 1} q={paper.questions[i]} change={(q) => changeQuestion(i, q)} />
            <Variant paper={paper} index={i} model={model} change={(q) => changeQuestion(i, q)} />
          </div>
        )}
      />
      <div id="save-exam" className="scroll-mt-16 rounded-xl border border-rule bg-surface px-5 py-4">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-brand"
            checked={checked}
            onChange={(e) => confirm(e.target.checked)}
          />
          已核对题目、分值、答案与解析，未含个人信息
        </label>
        <p className="mb-3 text-sm text-ink-2">仅保存到教务。发布到资料页时可单独选择是否附上解析。</p>
        {error && (
          <p role="alert" className="mb-2 text-danger">
            {error}
          </p>
        )}
        <Button disabled={!checked || busy} onClick={save}>
          {busy ? "正在保存…" : "确认保存专项卷"}
        </Button>
      </div>
    </fieldset>
  );
}
