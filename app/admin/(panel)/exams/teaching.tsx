import type { Explanation } from "@/lib/exam";
import { MathText } from "@/components/exams/math";
import { VectorLab } from "@/components/exams/vector-lab";

export function Teaching({ explanation: x }: { explanation: Explanation }) {
  return (
    <section className="space-y-4">
      <p className="text-sm text-brand">AI 解题草稿　/　请核对推导</p>
      <h2 className="text-xl font-semibold">{x.title}</h2>
      <p>
        <MathText text={x.problem} />
      </p>
      {x.diagram && <VectorLab initial={x.diagram} />}
      <ol className="divide-y divide-rule rounded-lg border border-rule bg-surface px-5">
        {x.steps.map((step, i) => (
          <li key={i} className="flex gap-4 py-5">
            <span className="tabular font-semibold text-brand">0{i + 1}</span>
            <div className="min-w-0 overflow-x-auto">
              <p className="mb-2 font-semibold">{step.label}</p>
              <MathText text={step.body} />
            </div>
          </li>
        ))}
      </ol>
      <p className="overflow-x-auto rounded-lg bg-brand-tint p-4 text-brand">
        <MathText text={x.result} />
      </p>
    </section>
  );
}
