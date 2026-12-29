"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PaperReader } from "@/components/exams/paper";
import type { Exam, ExamQuestion } from "@/lib/exam";
import { confirmExam } from "@/app/admin/exam-actions";

function QuestionForm({ q, n, change }: { q: ExamQuestion; n: number; change: (q: ExamQuestion) => void }) {
  return (
    <details className="my-2 rounded-lg border border-rule px-3">
      <summary className="cursor-pointer py-3 text-sm font-medium text-brand">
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

export function Draft({ initial, reason }: { initial: Exam; reason: string }) {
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
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h2 className="text-xl font-semibold">核对试卷</h2>
        <p className="mt-2 text-ink-2">{reason}</p>
        <label className="mt-4 block">
          卷名
          <input
            className="field mt-1"
            maxLength={80}
            value={paper.title}
            onChange={(e) => update({ ...paper, title: e.target.value })}
          />
        </label>
        <label className="mt-2 block">
          考查范围
          <textarea
            rows={2}
            className="field mt-1"
            maxLength={280}
            value={paper.scope}
            onChange={(e) => update({ ...paper, scope: e.target.value })}
          />
        </label>
      </div>
      <PaperReader
        paper={paper}
        edit={(i) => (
          <QuestionForm
            n={i + 1}
            q={paper.questions[i]}
            change={(q) => update({ ...paper, questions: paper.questions.map((o, j) => (j === i ? q : o)) })}
          />
        )}
      />
      <div className="rounded-lg border border-rule bg-surface px-5 py-4">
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
    </div>
  );
}
