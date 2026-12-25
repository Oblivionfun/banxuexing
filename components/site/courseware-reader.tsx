import type { Deck } from "@/lib/courseware";

export function CoursewareReader({ deck }: { deck: Deck }) {
  return <div className="space-y-5">
    {deck.pages.some(page => page.answer) && <p className="text-sm text-ink-2">请先独立作答，再展开解析。自测不计分，复测结果由教务单独记录。</p>}
    {deck.pages.map(({ heading, body, answer, wrong, cause }, i) => (
      <article tabIndex={-1} id={`page-${i}`} key={i} className="rounded-lg border border-rule bg-surface target:border-brand focus:border-brand p-5 wrap-anywhere sm:p-8">
        <p className="mb-2 text-sm font-medium text-brand">{answer ? "想一想" : "讲解"} · {i + 1} / {deck.pages.length}</p>
        <h2 className="text-xl font-semibold">{heading}</h2>
        <p className="mt-4 max-w-[34em] leading-relaxed whitespace-pre-wrap">{body}</p>
        {answer && <details className="mt-5 border-t border-rule pt-1">
          <summary className="cursor-pointer py-3 font-medium text-brand">查看解析</summary>
          <div className="space-y-3 rounded-lg bg-brand-tint p-4">
            {wrong && <div>
              <p className="text-sm font-medium text-ink-2">学生原答</p>
              <p className="mt-1 leading-relaxed line-through decoration-ink-3/50 whitespace-pre-wrap">{wrong}</p>
            </div>}
            {cause && <p className="leading-relaxed"><span className="font-medium text-ink-2">错因　</span>{cause}</p>}
            <div>
              {wrong && <p className="text-sm font-medium text-ink-2">订正</p>}
              <p className="mt-1 leading-relaxed whitespace-pre-wrap">{answer}</p>
            </div>
          </div>
        </details>}
      </article>
    ))}
  </div>;
}
