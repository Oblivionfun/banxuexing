"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { registerAssessment } from "@/app/admin/insight-actions";

type Row = {
  id: number;
  subjectId: number;
  date: string;
  title: string;
  earned: number;
  possible: number;
  scores: string;
  note: string;
  revision: number;
};
type Props = {
  subjects: { id: number; name: string }[];
  today: string;
  selected?: number;
  exam?: { id: number; questions: { topic: string; points: number }[] };
  row?: Row;
};

export function AssessmentEditor({ subjects, today, selected, exam, row }: Props) {
  const [pending, start] = useTransition();
  const [error, report] = useState("");
  const [saved, tell] = useState("");
  const [scores, setScores] = useState<string[]>(() =>
    exam ? (row ? JSON.parse(row.scores).map(String) : exam.questions.map(() => "")) : [],
  );
  const router = useRouter();
  const box = useRef<HTMLDetailsElement>(null);
  const label = row ? "更正成绩" : exam ? "登记逐题成绩" : "登记校内成绩";
  const total = scores.reduce((sum, item) => sum + Number(item), 0);
  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const fields = {
      id: row?.id,
      revision: row?.revision,
      subjectId: Number(data.get("subject")),
      date: data.get("date"),
      note: data.get("note"),
      confirm: data.has("confirm"),
    };
    const input = exam
      ? { ...fields, kind: "exam", examId: exam.id, scores: scores.map((s) => (s === "" ? null : Number(s))) }
      : {
          ...fields,
          kind: "school",
          title: data.get("title"),
          earned: Number(data.get("earned")),
          possible: Number(data.get("possible")),
        };
    report("");
    tell("");
    start(async () => {
      try {
        const response = await registerAssessment(input);
        if (response.error) {
          report(response.error);
          return;
        }
        if (box.current) box.current.open = false;
        if (!row) {
          form.reset();
          setScores(scores.map(() => ""));
        }
        tell("已保存到教务学情记录。");
        router.refresh();
      } catch {
        report("未收到确认，请刷新查看记录后再试。");
      }
    });
  }
  return (
    <div className="min-w-0">
      <details
        ref={box}
        className="group"
        onToggle={(e) => {
          if (e.currentTarget.open) tell("");
        }}
      >
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand">
          {row ? <PencilLine className="size-4" /> : <Plus className="size-4" />}
          {label}
        </summary>
        <form
          className="mt-1 mb-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
        >
          <fieldset disabled={pending} className="min-w-0 space-y-4 rounded-lg border border-rule bg-paper p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="min-w-0">
                考试科目
                <select
                  name="subject"
                  className="field mt-1"
                  required
                  defaultValue={row?.subjectId || selected || ""}
                >
                  <option value="" disabled>
                    选择科目
                  </option>
                  {subjects.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="min-w-0">
                考试日期
                <input
                  required
                  type="date"
                  className="field mt-1 min-w-0 max-w-full"
                  name="date"
                  max={today}
                  defaultValue={row?.date ?? today}
                />
              </label>
            </div>
            {exam ? (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="tabular font-medium">
                    已填 {scores.filter((s) => s !== "").length} / {scores.length} 题　合计 {total} 分
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setScores(scores.map((s, i) => (s === "" ? String(exam.questions[i].points) : s)))
                    }
                  >
                    未填题按满分补齐
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {exam.questions.map(({ topic, points }, i) => (
                    <label key={i} className="min-w-0 rounded-md border border-rule bg-surface p-2">
                      <span className="block text-sm wrap-anywhere">
                        {i + 1}. {topic}
                      </span>
                      <span className="mt-1 flex items-center gap-1">
                        <input
                          className="field min-w-0 flex-1 px-2 tabular"
                          type="number"
                          inputMode="numeric"
                          required
                          min={0}
                          max={points}
                          step={1}
                          aria-label={"第 " + (i + 1) + " 题得分"}
                          value={scores[i]}
                          onChange={(e) => setScores(scores.map((s, j) => (i === j ? e.target.value : s)))}
                        />
                        <span className="shrink-0 text-sm text-ink-2">/ {points}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <label className="block">
                  考试名称
                  <input
                    name="title"
                    className="field mt-1"
                    required
                    maxLength={80}
                    defaultValue={row?.title}
                    placeholder="例如 期中考试"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    实得分
                    <input
                      name="earned"
                      className="field mt-1"
                      type="number"
                      min={0}
                      max={2000}
                      step={1}
                      inputMode="numeric"
                      defaultValue={row?.earned}
                      required
                    />
                  </label>
                  <label>
                    满分
                    <input
                      name="possible"
                      className="field mt-1"
                      type="number"
                      min={1}
                      max={2000}
                      step={1}
                      inputMode="numeric"
                      defaultValue={row?.possible ?? 100}
                      required
                    />
                  </label>
                </div>
              </>
            )}
            <label className="block">
              教务备注（选填）
              <textarea
                name="note"
                rows={2}
                className="field mt-1"
                maxLength={400}
                defaultValue={row?.note}
                placeholder="失分环节、下次核对方法。仅供教务查看。"
              />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input className="size-4 shrink-0 accent-brand" required name="confirm" type="checkbox" />
              已核对考试信息和分数
            </label>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <Button type="submit">{pending ? "保存中…" : "保存成绩"}</Button>
          </fieldset>
        </form>
      </details>
      {saved && (
        <p role="status" className="text-sm text-success">
          {saved}
        </p>
      )}
    </div>
  );
}
