"use client";

import { useActionState } from "react";
import { addReview } from "@/app/admin/review-actions";
import { SubmitButton } from "@/components/admin/buttons";

export function ReviewForm({ id, questions, today }: { id: number; questions: { page: number; heading: string }[]; today: string }) {
  const [message, action] = useActionState(addReview, "");
  return <form action={action} className="space-y-3 rounded-lg border border-rule bg-surface p-5">
    <h2 className="text-lg font-semibold">记录复测</h2>
    <input type="hidden" name="deckId" value={id} />
    <label className="block">复测题目<select className="field" name="page" required>
      {questions.map(item => <option value={item.page} key={item.page}>{item.page + 1} · {item.heading}</option>)}
    </select></label>
    <label className="block">复测日期<input className="field" type="date" name="date" defaultValue={today} max={today} required /></label>
    <label className="block">核对结果<select className="field" name="correct" defaultValue="" required>
      <option disabled value="">请选择</option><option value="yes">已答对</option><option value="no">需再练</option>
    </select></label>
    <label className="block">作答情况或下次建议<textarea className="field" name="note" maxLength={300} /></label>
    <label className="flex items-start gap-2"><input className="mt-1 size-5 shrink-0" required type="checkbox" name="confirm" value="yes" />已核对本人作答，确认向档案查看者展示</label>
    <SubmitButton>确认记录复测</SubmitButton>
    <p role="status" className="text-brand">{message}</p>
  </form>;
}
