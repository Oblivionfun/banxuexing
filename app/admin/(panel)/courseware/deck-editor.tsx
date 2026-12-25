import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Undo2 } from "lucide-react";
import { Field } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { blankPage, type Deck } from "@/lib/courseware";

type Props = {
  deck: Deck;
  change: (deck: Deck, slide?: number) => void;
  preview: (slide: number) => void;
  showSlide: (slide: number) => void;
};

export function DeckEditor({ deck, change, preview, showSlide }: Props) {
  const [removed, setRemoved] = useState<{ page: Deck["pages"][number]; index: number }>();

  function restore() {
    if (!removed) return;
    const pages = [...deck.pages];
    pages.splice(removed.index, 0, removed.page);
    change({ ...deck, pages });
    setRemoved(undefined);
  }

  return (
    <section className="min-w-0 space-y-5">
      <Field label="课件标题" htmlFor="title">
        <input className="field" id="title" maxLength={36} value={deck.title} placeholder="例如 等式两边的平衡"
          onFocus={() => showSlide(0)} onChange={e => change({ ...deck, title: e.target.value })} />
      </Field>
      <p className="text-sm text-ink-2">有解析的题目会另生成答案页。在手机上，学生可以先答题再展开解析。</p>
      {removed && <div className="flex flex-wrap items-center justify-between rounded-md bg-brand-tint px-3 text-sm" role="status">
        已删除第 {removed.index + 1} 页
        <Button variant="link" className="min-h-11 text-sm" onClick={restore}><Undo2 />撤销删除</Button>
      </div>}
      {deck.pages.map((page, i) => {
        const slide = 1 + i + deck.pages.slice(0, i).filter(p => p.answer).length;
        const answer = slide + Number(Boolean(page.answer));
        function update(key: keyof typeof page, value: string) {
          const pages = deck.pages.map((p, n) => n === i ? { ...p, [key]: value } : p);
          const review = key === "answer" || key === "wrong" || key === "cause";
          change({ ...deck, pages }, slide + Number(review && !!pages[i].answer));
        }
        function move(by: -1 | 0 | 1) {
          const pages = [...deck.pages];
          pages.splice(i, 1);
          if (by) pages.splice(i + by, 0, page);
          else setRemoved({ page, index: i });
          change({ ...deck, pages });
        }
        return <section key={i} className="space-y-3 border-t border-rule pt-3">
          <div className="flex items-center justify-between">
            <button className="min-h-11 font-medium text-brand hover:underline" onClick={() => preview(slide)}>第 {i + 1} 页 · 预览</button>
            <div className="flex">
              <Button variant="ghost" size="icon" aria-label={`上移第 ${i + 1} 页`} disabled={!i} onClick={() => move(-1)}><ArrowUp /></Button>
              <Button variant="ghost" size="icon" aria-label={`下移第 ${i + 1} 页`} disabled={i === deck.pages.length - 1} onClick={() => move(1)}><ArrowDown /></Button>
              <Button variant="ghost" size="icon" aria-label={`删除第 ${i + 1} 页`} disabled={deck.pages.length < 2} onClick={() => move(0)}><Trash2 /></Button>
            </div>
          </div>
          <Field label="页标题" htmlFor={`heading-${i}`}>
            <input className="field" id={`heading-${i}`} aria-label={`页标题 ${i + 1}`} maxLength={24} value={page.heading}
              onFocus={() => showSlide(slide)} onChange={e => update("heading", e.target.value)} />
          </Field>
          <Field label="正文" htmlFor={`body-${i}`}>
            <textarea rows={3} className="field" id={`body-${i}`} aria-label={`正文 ${i + 1}`} placeholder="讲解或题目，最多 160 字" maxLength={160} value={page.body}
              onFocus={() => showSlide(slide)} onChange={e => update("body", e.target.value)} />
          </Field>
          <Field label="解析（选填）" htmlFor={`answer-${i}`}>
            <textarea rows={2} className="field" id={`answer-${i}`} aria-label={`解析 ${i + 1}`} placeholder="写下解题过程和答案" maxLength={160} value={page.answer}
              onFocus={() => showSlide(answer)} onChange={e => update("answer", e.target.value)} />
          </Field>
          <details open={Boolean(page.wrong || page.cause)}>
            <summary className="cursor-pointer py-3 text-sm font-medium text-brand">学生原答与错因（选填，需先填解析）</summary>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="学生原答" htmlFor={`wrong-${i}`}>
                <textarea rows={2} className="field" id={`wrong-${i}`} aria-label={`学生原答 ${i + 1}`} maxLength={160} value={page.wrong}
                  onFocus={() => showSlide(answer)} onChange={e => update("wrong", e.target.value)} />
              </Field>
              <Field label="错因" htmlFor={`cause-${i}`}>
                <textarea rows={2} className="field" id={`cause-${i}`} aria-label={`错因 ${i + 1}`} maxLength={160} value={page.cause}
                  onFocus={() => showSlide(answer)} onChange={e => update("cause", e.target.value)} />
              </Field>
            </div>
          </details>
        </section>;
      })}
      <Button variant="outline" disabled={deck.pages.length >= 12}
        onClick={() => {
          setRemoved(undefined);
          change({ ...deck, pages: [...deck.pages, blankPage] }, deck.pages.length + 1 + deck.pages.filter(p => p.answer).length);
        }}><Plus />添加一页</Button>
    </section>
  );
}
