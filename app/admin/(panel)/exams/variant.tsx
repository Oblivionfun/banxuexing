"use client";

import { useState } from "react";
import { RefreshCw, Undo2 } from "lucide-react";
import { requestQuestionVariant } from "@/app/admin/exam-actions";
import { vectorVariant } from "@/lib/exam-build";
import type { Exam, ExamQuestion } from "@/lib/exam";
import { ReviewRequest, type Model } from "./generation";

export function Variant({ paper, index, model, change }: {
  paper: Exam;
  index: number;
  model: Model;
  change: (q: ExamQuestion) => void;
}) {
  const [last, remember] = useState<{ previous: ExamQuestion; next: ExamQuestion }>();
  const [error, report] = useState("");
  const [reviewing, review] = useState(false);
  const [busy, wait] = useState(false);
  const q = paper.questions[index];
  const source = q.topic + "\n" + q.stem;
  const useModel = paper.engine === "ai";
  const canUndo = last && last.next === q;

  async function replace() {
    report("");
    wait(true);
    try {
      const result = useModel
        ? await requestQuestionVariant({ kind: q.kind, source, level: paper.level, confirm: true })
        : { question: vectorVariant(paper, index, crypto.getRandomValues(new Uint32Array(1))[0]) };
      if (!result.question) {
        report("error" in result ? result.error : "没有可用的新题，已保留原题。");
        return;
      }
      const next = result.question;
      const normalize = (text: string) => text.normalize("NFKC").replace(/\s/g, "");
      if (paper.questions.some((item) => normalize(item.stem) === normalize(next.stem))) {
        report("新题与卷中已有题目重复，已保留原题。");
        return;
      }
      remember({ previous: q, next });
      change(next);
    } catch {
      report("换题中断，已保留原题。");
    } finally {
      review(false);
      wait(false);
    }
  }

  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-x-4">
        <button className="inline-flex min-h-11 items-center gap-1.5 text-ink-2 hover:text-brand"
          disabled={busy || !q.stem.trim()} aria-label={"换第 " + (index + 1) + " 题"}
          onClick={() => useModel ? review(true) : void replace()}>
          <RefreshCw className="size-4" />换一题
        </button>
        {canUndo && (
          <button className="inline-flex min-h-11 items-center gap-1.5 text-brand"
            onClick={() => { change(last.previous); remember(undefined); report(""); }}>
            <Undo2 className="size-4" />撤销换题
          </button>
        )}
      </div>
      {error && <p role="alert" className="pb-2 text-danger">{error}</p>}
      {reviewing && <ReviewRequest request={{ action: "variant" }} text={source} model={model} emphasis=""
        replace={false} pending={busy} close={() => review(false)} proceed={() => void replace()} />}
    </div>
  );
}
