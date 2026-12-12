"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { generateCourseware, saveCourseware } from "@/app/admin/courseware-actions";
import { Field, FormSection } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { blankPage, deckError, deckSchema, exampleDeck, lessonPrompt, outlineFromText, slidePages, type Deck } from "@/lib/courseware";

type Props = { initial?: Deck; ai: boolean; source: string; selected?: number; lessons: { id: number; label: string }[] };

export function CoursewareEditor({ initial, ai, source, selected, lessons }: Props) {
  const router = useRouter();
  const [raw, setRaw] = useState(source);
  const [deck, setDeck] = useState<Deck>(initial ?? { title: "", pages: [blankPage] });
  const [json, setJson] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [checked, setChecked] = useState(false);
  const [consent, setConsent] = useState(false);
  const slides = slidePages(deck);
  const [index, setIndex] = useState(0);
  const current = slides[Math.min(index, slides.length - 1)];
  const dirty = Boolean(deck.pages.length > 1 || deck.title || deck.pages.some((page) => page.heading || page.body || page.answer || page.wrong || page.cause));
  const ask = () => !dirty || window.confirm("替换当前编辑内容？已保存的课件会保留。");

  function change(next: Deck, focus = 0) {
    setDeck(next);
    setChecked(false);
    setError("");
    setIndex(focus);
  }
  function importDeck() {
    try {
      const result = deckSchema.safeParse(JSON.parse(json.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")));
      if (!result.success) return setError(deckError(result.error));
      if (ask()) change(result.data);
    } catch {
      setError("请粘贴完整的 JSON，去掉说明文字。");
    }
  }
  function generate() {
    if (!ask()) return;
    start(async () => {
      try {
        const result = await generateCourseware({ source: raw, confirm: consent });
        if (result.deck) change(result.deck);
        else setError(result.error);
      } catch { setError("连接中断，请稍后再试。"); }
    });
  }
  function save() {
    const parsed = deckSchema.safeParse(deck);
    if (!parsed.success) return setError(deckError(parsed.error));
    start(async () => {
      try {
        const result = await saveCourseware({ deck: parsed.data, lessonId: selected ?? 0, confirm: checked });
        if (result.id) router.push(`/admin/courseware/${result.id}`);
        else setError(result.error ?? "保存未完成。");
      } catch { setError("请检查网络和登录状态，并在课件列表中核实是否保存成功。"); }
    });
  }

  return (
    <fieldset disabled={pending} className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-5 lg:self-stretch">
        <section className="space-y-4 rounded-lg border border-rule bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">准备材料</h2>
            <Button variant="outline" onClick={() => { if (ask()) change(exampleDeck); }}>载入数学示例</Button>
          </div>
          {lessons.length > 0 && <Field label="从课程提取文字" htmlFor="lesson">
            <select id="lesson" className="field min-w-0 truncate" value={selected ?? ""}
              onChange={(e) => {
                if ((dirty || raw !== source) && !window.confirm("切换课程会清空本页未保存的内容，继续吗？")) return;
                router.push("/admin/courseware" + (e.target.value ? "?lesson=" + e.target.value : ""));
              }}>
              <option value="">自行输入</option>
              {lessons.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </Field>}
          <Field label="讲义、错题或课堂纪要" htmlFor="source" hint="课程带入时会替换已知姓名、常见手机号、邮箱和网址，请复核。按行排版在本机完成，每行生成一页，长行自动拆分。">
            <textarea className="field" rows={5} id="source" value={raw}
              placeholder="粘贴题目、易错步骤和解题提示，或直接编写。"
              onChange={(e) => { setRaw(e.target.value); setConsent(false); }} />
          </Field>
          {ai ? <label className="flex items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            已移除个人信息，同意将框内文字发送给站点配置的模型。
          </label> : <p className="text-sm text-ink-2">站内模型未配置，可按行排版，或用下方提示词让其他 AI 起草。</p>}
          <div className="flex flex-wrap gap-2">
            {ai && <Button disabled={!consent || !raw.trim()} onClick={generate}>{pending ? "生成中…" : "AI 生成草稿"}</Button>}
            <Button variant={ai ? "outline" : "default"} disabled={!raw.trim()} onClick={() => {
              const next = outlineFromText(raw);
              if (!next) return setError("请精简到 12 页以内，或分成两份课件。");
              if (ask()) change(next);
            }}>按行排版</Button>
          </div>
          <details>
            <summary className="cursor-pointer py-3 font-medium text-brand">使用其他 AI 起草 · 导入 JSON</summary>
            <p className="mb-2 text-sm text-ink-2">先去掉姓名和联系方式。复制下方提示词给你选用的 AI，再粘贴它的回答。</p>
            <textarea className="field mb-3" rows={3} readOnly aria-label="备课提示词"
              onFocus={(e) => e.target.select()} value={lessonPrompt(raw)} />
            <textarea className="field mb-3" rows={3} aria-label="AI 返回的 JSON" value={json} onChange={(e) => setJson(e.target.value)} />
            <Button variant="outline" disabled={!json.trim()} onClick={importDeck}>导入草稿</Button>
          </details>
          {error && <p className="text-danger" role="alert">{error}</p>}
        </section>
        <div className="overflow-hidden rounded-lg border border-rule bg-surface lg:sticky lg:top-4">
          <div className={`flex min-h-52 flex-col justify-center gap-3 p-6 wrap-anywhere sm:min-h-72 ${current.cover ? "bg-brand text-white" : "bg-paper text-ink"}`}>
            <p className="text-sm">{current.label}</p>
            <p className="text-xl font-semibold">{current.heading || "课件预览"}</p>
            <p className="whitespace-pre-wrap">{current.body}</p>
          </div>
          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <Button variant="ghost" disabled={!index} onClick={() => setIndex(index - 1)}>上一页</Button>
            <span className="text-sm tabular-nums">PPTX · {index + 1} / {slides.length}</span>
            <Button variant="ghost" disabled={index >= slides.length - 1} onClick={() => setIndex(index + 1)}>下一页</Button>
          </div>
        </div>
      </div>
      <div className="min-w-0 space-y-6 rounded-lg border border-rule bg-surface p-4 sm:p-6">
        <FormSection title="核对课件" description="填写解析后，PPTX 会多一页答案，手机上可先做题再展开。错题可补学生原答和错因，答案页会并排展示；没有原答时只讲题。">
          <Field label="课件标题" htmlFor="title">
            <input className="field" id="title" maxLength={36} value={deck.title} onChange={(e) => change({ ...deck, title: e.target.value })} />
          </Field>
        </FormSection>
        {deck.pages.map((page, i) => {
          const slide = 1 + i + deck.pages.slice(0, i).filter((p) => p.answer).length;
          function update(key: keyof typeof page, value: string) {
            const pages = deck.pages.map((p, n) => n === i ? { ...p, [key]: value } : p);
            change({ ...deck, pages }, slide + Number(key === "answer" && !!value));
          }
          function move(by: number) {
            const pages = [...deck.pages];
            pages.splice(i, 1);
            if (by) pages.splice(i + by, 0, page);
            change({ ...deck, pages });
          }
          return <section key={i} className="space-y-3 border-t border-rule pt-4">
            <div className="flex items-center justify-between">
              <button className="min-h-11 font-medium text-brand" onClick={() => setIndex(slide)}>第 {i + 1} 页 · 预览</button>
              <div>
                <Button variant="ghost" size="icon" aria-label={`上移第 ${i + 1} 页`} disabled={!i} onClick={() => move(-1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon" aria-label={`下移第 ${i + 1} 页`} disabled={i === deck.pages.length - 1} onClick={() => move(1)}><ArrowDown /></Button>
                <Button variant="ghost" size="icon" aria-label={`删除第 ${i + 1} 页`} disabled={deck.pages.length < 2} onClick={() => move(0)}><Trash2 /></Button>
              </div>
            </div>
            <input className="field" aria-label={`页标题 ${i + 1}`} placeholder="页标题" maxLength={24} value={page.heading} onChange={(e) => update("heading", e.target.value)} />
            <textarea rows={3} className="field" aria-label={`正文 ${i + 1}`} placeholder="讲解或题目，最多 160 字" maxLength={160} value={page.body} onChange={(e) => update("body", e.target.value)} />
            <textarea rows={2} className="field" aria-label={`解析 ${i + 1}`} placeholder="自测解析（选填）" maxLength={160} value={page.answer} onChange={(e) => update("answer", e.target.value)} />
            <div className="grid gap-2 sm:grid-cols-2">
              <textarea rows={2} className="field" aria-label={`学生原答 ${i + 1}`} placeholder="学生原答（选填，需先填解析）" maxLength={160} value={page.wrong} onChange={(e) => update("wrong", e.target.value)} />
              <textarea rows={2} className="field" aria-label={`错因 ${i + 1}`} placeholder="错因（选填）" maxLength={160} value={page.cause} onChange={(e) => update("cause", e.target.value)} />
            </div>
          </section>;
        })}
        <Button variant="outline" disabled={deck.pages.length >= 12}
          onClick={() => change({ ...deck, pages: [...deck.pages, blankPage] }, slides.length)}><Plus />添加一页</Button>
        <label className="flex items-center gap-2 border-t border-rule pt-5">
          <input type="checkbox" className="size-5 shrink-0" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          已核对题目、解析、学生原答和隐私信息
        </label>
        {error && <p className="text-danger">{error}</p>}
        <Button className="w-full" disabled={!checked} onClick={save}>{pending ? "处理中…" : "确认保存到教务"}</Button>
      </div>
    </fieldset>
  );
}
