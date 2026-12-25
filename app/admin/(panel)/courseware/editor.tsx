"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import { generateCourseware, saveCourseware } from "@/app/admin/courseware-actions";
import { Field } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { blankPage, deckError, deckSchema, exampleDeck, lessonPrompt, outlineFromText, slidePages, type Deck } from "@/lib/courseware";
import { DeckEditor } from "./deck-editor";
import { readLessonSource } from "./source-actions";

const steps = ["准备材料", "核对课件", "预览保存"] as const;
type Step = typeof steps[number];
type Props = { initial?: Deck; ai: boolean; source: string; selected?: number; lessons: { id: number; label: string }[] };

function useDraftGuard(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function beforeNavigate(event: MouseEvent) {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target || link.hasAttribute("download") || link.origin !== location.origin) return;
      if (link.pathname === location.pathname && link.search === location.search) return;
      if (!window.confirm("课件或材料尚未保存，离开后将丢失本页的编辑。确定离开吗？")) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", beforeNavigate, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", beforeNavigate, true);
    };
  }, [unsaved]);
}

export function CoursewareEditor({ initial, ai, source, selected, lessons }: Props) {
  const router = useRouter();
  const [raw, setRaw] = useState(source);
  const [deck, setDeck] = useState<Deck>(initial ?? { title: "", pages: [blankPage] });
  const [json, setJson] = useState("");
  const [lessonId, setLessonId] = useState(selected ?? 0);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [checked, setChecked] = useState(false);
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<Step>(initial ? "核对课件" : "准备材料");
  const editor = useRef<HTMLFieldSetElement>(null);
  const [edited, setEdited] = useState(false);
  const [saved, setSaved] = useState(false);
  const [revision, setRevision] = useState(0);
  const slides = slidePages(deck);
  const [index, setIndex] = useState(0);
  const current = slides[Math.min(index, slides.length - 1)];
  const hasDeck = Boolean(deck.pages.length > 1 || deck.title || deck.pages.some(page => Object.values(page).some(Boolean)));
  useDraftGuard(!saved && (edited || raw !== source || !!json || lessonId !== (selected ?? 0)));

  function go(next: Step) {
    setStep(next);
    setError("");
    requestAnimationFrame(() => {
      editor.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      editor.current?.scrollIntoView({ block: "start" });
    });
  }
  function change(next: Deck, focus = 0) {
    setDeck(next);
    setEdited(true);
    setChecked(false);
    setError("");
    setIndex(focus);
  }
  function confirmReplace() {
    return !hasDeck || window.confirm("替换当前编辑内容？已保存的课件会保留。");
  }
  function replace(next: Deck, confirmed = false) {
    if (!confirmed && !confirmReplace()) return;
    change(next);
    setRevision(value => value + 1);
    go("核对课件");
  }
  function importDeck() {
    try {
      const result = deckSchema.safeParse(JSON.parse(json.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")));
      if (!result.success) return setError(deckError(result.error));
      replace(result.data);
    } catch {
      setError("请粘贴完整的 JSON，去掉说明文字。");
    }
  }
  function extract() {
    if (raw.trim() && !window.confirm("用关联课程的纪要替换材料框中的文字？已编辑的课件会保留。")) return;
    start(async () => {
      try {
        const result = await readLessonSource(lessonId);
        if (!result.text) return setError(result.error ?? "这节课还没有可提取的文字。");
        setRaw(result.text);
        setConsent(false);
        setError("");
      } catch { setError("未能提取课程文字，原材料已保留。"); }
    });
  }
  function generate() {
    if (!confirmReplace()) return;
    start(async () => {
      try {
        const result = await generateCourseware({ source: raw, confirm: consent });
        if (result.deck) replace(result.deck, true);
        else setError(result.error);
      } catch { setError("连接中断，请稍后再试。"); }
    });
  }
  function save() {
    const parsed = deckSchema.safeParse(deck);
    if (!parsed.success) {
      go("核对课件");
      setChecked(false);
      setError(deckError(parsed.error));
      const [key, page, field] = parsed.error.issues[0].path;
      requestAnimationFrame(() => {
        const input = document.getElementById(key === "title" ? "title" : `${String(field)}-${String(page)}`);
        const details = input?.closest("details");
        if (details) details.open = true;
        input?.focus();
      });
      return;
    }
    start(async () => {
      try {
        const result = await saveCourseware({ deck: parsed.data, lessonId, confirm: checked });
        if (result.id) {
          setSaved(true);
          router.replace(`/admin/courseware/${result.id}`);
        } else setError(result.error ?? "保存未完成。");
      } catch { setError("请检查网络和登录状态，并在课件列表中核实是否保存成功。"); }
    });
  }

  const lessonSelect = (id: string) => lessons.length > 0 && <Field label="关联课程" htmlFor={id}>
    <select id={id} className="field min-w-0 truncate" value={lessonId} onChange={event => {
      setLessonId(Number(event.target.value));
      setChecked(false);
      setError("");
    }}>
      <option value={0}>不关联课程</option>
      {lessons.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
  </Field>;

  return (
    <fieldset ref={editor} disabled={pending || saved} aria-busy={pending}
      className="min-w-0 scroll-mt-[calc(3.5rem+env(safe-area-inset-top))] [&_.field]:scroll-mt-48 lg:[&_.field]:scroll-mt-20">
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 mb-4 grid items-center gap-2 border-b border-rule bg-paper py-2 lg:static lg:grid-cols-2 lg:gap-6">
        <div role="group" aria-label="备课步骤" className="flex gap-1 rounded-lg border border-rule bg-surface p-1">
          {steps.map(name => <button key={name} type="button" aria-pressed={step === name}
            className="min-h-11 flex-1 rounded-md text-sm font-medium text-ink-2 motion-safe:transition-colors hover:text-brand aria-pressed:bg-brand-tint aria-pressed:text-brand lg:text-base"
            onClick={() => go(name)}>{name}</button>)}
        </div>
        <div className="flex items-center justify-between gap-2 text-sm text-ink-2">
          {hasDeck ? <>
            <span>{deck.pages.length} 页内容 · {deck.pages.filter(page => page.answer).length} 道自测</span>
            <span className="tabular-nums">PPTX · {index + 1} / {slides.length}</span>
          </> : <span>可从材料起草，也可以直接编写。</span>}
        </div>
        {error && <p role="alert" className="rounded-lg bg-danger-tint p-3 text-sm text-danger lg:col-span-2">{error}</p>}
        {pending && step === "准备材料" && <p role="status" className="text-sm text-brand lg:col-span-2">正在处理材料…</p>}
      </div>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
        <div className={`min-w-0 space-y-4 rounded-lg border border-rule bg-surface p-4 sm:p-6 ${step === "准备材料" ? "" : "hidden"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">准备材料</h2>
            <Button variant="outline" onClick={() => replace(exampleDeck)}>载入数学示例</Button>
          </div>
          {step === "准备材料" && lessonSelect("source-lesson")}
          {lessonId > 0 && <div className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
            <Button variant="link" className="min-h-11 text-sm" onClick={extract}>从课程提取文字</Button>
            只替换下方材料，保留课件草稿。
          </div>}
          <Field label="讲义、错题或课堂纪要" htmlFor="source" hint="从课程带入的姓名、联系方式等已初步替换，请再次核对。每行排成一页，长行自动拆分。">
            <textarea className="field" rows={5} id="source" value={raw}
              placeholder="粘贴题目、易错步骤和解题提示。"
              onChange={event => { setRaw(event.target.value); setConsent(false); }} />
          </Field>
          {ai && <label className="flex items-start gap-2 text-sm text-ink-2">
            <input type="checkbox" className="mt-1 size-4 shrink-0" checked={consent} onChange={event => setConsent(event.target.checked)} />
            已移除个人信息，同意将框内文字发送给站点配置的模型。
          </label>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={!raw.trim()} onClick={() => {
              const next = outlineFromText(raw);
              if (!next) return setError("请精简到 12 页以内，或分成两份课件。");
              replace(next);
            }}>按行排版</Button>
            {ai && <Button variant="outline" disabled={!consent || !raw.trim()} onClick={generate}>AI 生成草稿</Button>}
            <Button variant="ghost" onClick={() => go("核对课件")}>{hasDeck ? "继续编辑" : "直接编写"} <ArrowRight /></Button>
          </div>
          <details className="border-t border-rule">
            <summary className="cursor-pointer py-3 font-medium text-brand">使用其他 AI 起草 · 导入 JSON</summary>
            <p className="mb-2 text-sm text-ink-2">先去掉姓名和联系方式。自行复制提示词给其他 AI，再粘贴它的回答。</p>
            <textarea className="field mb-3" rows={3} readOnly aria-label="备课提示词"
              onFocus={event => event.target.select()} value={lessonPrompt(raw)} />
            <textarea className="field mb-3" rows={3} aria-label="AI 返回的 JSON" value={json} onChange={event => setJson(event.target.value)} />
            <Button variant="outline" disabled={!json.trim()} onClick={importDeck}>导入草稿</Button>
          </details>
        </div>
        <div className={`min-w-0 rounded-lg border border-rule bg-surface p-4 sm:p-6 ${step === "核对课件" ? "" : step === "预览保存" ? "hidden lg:block" : "hidden"}`}>
          <DeckEditor key={revision} deck={deck} change={change} showSlide={setIndex} preview={slide => {
            setIndex(slide);
            if (!window.matchMedia("(min-width: 64rem)").matches) go("预览保存");
          }} />
          <Button className="mt-6 w-full lg:hidden" onClick={() => go("预览保存")}>预览并核对保存范围 <ArrowRight /></Button>
        </div>
        <div className={`min-w-0 space-y-4 lg:sticky lg:top-20 ${step === "预览保存" ? "" : "hidden lg:block"}`}>
          <section aria-label="课件预览" className="overflow-hidden rounded-lg border border-rule bg-surface">
            <div className={`flex min-h-48 flex-col justify-center gap-3 p-5 wrap-anywhere sm:min-h-60 sm:p-6 ${current.cover ? "bg-brand text-white" : "bg-paper text-ink"}`}>
              <p className="text-sm">{current.label}</p>
              <h2 className="text-xl font-semibold">{current.heading || "课件预览"}</h2>
              <p className="max-h-56 overflow-y-auto whitespace-pre-wrap">{current.body || (!hasDeck && "载入示例或编写内容，就能在这里逐页核对。")}</p>
            </div>
            {hasDeck && <div className="flex items-center justify-between gap-1 px-2 py-1">
              <Button variant="ghost" className="px-2" disabled={!index} onClick={() => setIndex(index - 1)}><ChevronLeft />上一页</Button>
              <span role="status" className="text-sm tabular-nums">{index + 1} / {slides.length}</span>
              <Button variant="ghost" className="px-2" disabled={index >= slides.length - 1} onClick={() => setIndex(index + 1)}>下一页<ChevronRight /></Button>
            </div>}
          </section>
          {step !== "准备材料" && <section className="space-y-4 rounded-lg border border-rule bg-surface p-4 sm:p-5">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><LockKeyhole className="size-4 text-brand" />保存后仅教务可见</h2>
              <p className="mt-1 text-sm text-ink-2">{initial ? "另存为新版本，原版的可见范围不变。" : "保存后可下载 PPTX，也可单独发布到学习档案。"}</p>
            </div>
            {lessonSelect("save-lesson")}
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-5 shrink-0" checked={checked} onChange={event => setChecked(event.target.checked)} />
              已核对题目、解析、学生原答和隐私信息
            </label>
            <Button className="w-full" disabled={!checked} onClick={save}>{pending ? "处理中…" : "确认保存到教务"}</Button>
            <Button variant="ghost" className="w-full lg:hidden" onClick={() => go("核对课件")}><ArrowLeft />返回编辑</Button>
          </section>}
        </div>
      </div>
    </fieldset>
  );
}
