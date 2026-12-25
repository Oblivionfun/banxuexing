"use client";

import { useActionState, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, ChevronRight, RotateCcw } from "lucide-react";
import { Field } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { requestDemo } from "./actions";

const example = "可以独立解一元一次方程了。移项时，记得检查符号有没有变化。";
const views = [
  { name: "教务记录", detail: "核对老师的反馈，预览家长将看到的内容。" },
  { name: "家庭档案", detail: "回看课堂重点，了解下节课要带什么。" },
  { name: "随堂练习", detail: "换一道相似的题，试试能不能独立做对。" },
] as const;
type View = (typeof views)[number]["name"];

export function LessonDemo() {
  const [view, setView] = useState<View>("家庭档案");
  const [draft, setDraft] = useState(example);
  const [feedback, setFeedback] = useState(example);
  const [answer, setAnswer] = useState<number>();
  const title = useRef<HTMLHeadingElement>(null);
  // 页内动作会卸载当前按钮，把键盘焦点带到新视角的标题。
  function openView(next: View) {
    setView(next);
    requestAnimationFrame(() => title.current?.focus());
  }
  function reset() {
    setDraft(example);
    setFeedback(example);
    setAnswer(undefined);
    setView("家庭档案");
  }

  return (
    <section id="course" tabIndex={-1} aria-label="课堂示例" className="paper-grid border-y border-rule">
      <div className="site-width grid items-center gap-5 py-9 md:grid-cols-[2fr_3fr] md:gap-10 md:py-16 lg:gap-24">
        <div>
          <h2 className="text-2xl font-semibold lg:text-3xl">一节数学课，三个视角</h2>
          <p className="mt-3 text-ink-2">从一条课后反馈，看到家里的复习和孩子的练习。</p>
          <div role="group" aria-label="切换课堂视角" className="mt-4 flex border-b border-rule md:mt-7 md:block md:border-t">
            {views.map(({ name, detail }) => (
              <button key={name} type="button" aria-pressed={view === name} aria-controls="lesson-example" aria-label={name}
                onClick={() => setView(name)}
                className="group flex min-h-12 flex-1 items-center justify-center border-b-2 border-transparent text-ink-2 transition-colors hover:text-brand aria-pressed:border-brand aria-pressed:text-brand md:w-full md:justify-between md:border-b md:border-rule md:py-5 md:text-left">
                <span>
                  <span className="font-semibold md:text-lg">{name}</span>
                  <span className="mt-1 hidden text-ink-2 md:block">{detail}</span>
                </span>
                <ChevronRight className="hidden size-5 shrink-0 motion-safe:transition-transform motion-safe:group-aria-pressed:translate-x-1 md:block" />
              </button>
            ))}
          </div>
        </div>
        <div id="lesson-example" className="min-w-0 rounded-xl border border-rule-strong bg-surface">
          <div className="flex items-center justify-between border-b border-rule px-5 py-2 sm:px-8">
            <span className="font-medium text-brand">初一数学 · 互动示例</span>
            <button className="flex min-h-11 items-center gap-1.5 text-sm text-ink-2 hover:text-brand" onClick={reset}>
              <RotateCcw className="size-4" />重置
            </button>
          </div>
          <div key={view} className="demo-sheet min-h-96 p-5 sm:p-8">
            <p className="tabular text-sm text-ink-3">周三　19:00 – 20:00</p>
            <h3 ref={title} tabIndex={-1} className="mt-2 text-lg font-semibold sm:text-xl">
              <span className="sr-only">{view}，</span>解方程时，移项为什么要变号？
            </h3>
            {view === "教务记录" && (
              <div className="mt-5">
                <Field label="本节反馈" htmlFor="example-feedback" hint="只在本页预览，请使用虚构内容。">
                  <textarea id="example-feedback" className="field" rows={3} maxLength={120}
                    value={draft} onChange={(event) => setDraft(event.target.value)} />
                </Field>
                <Button className="mt-5" disabled={!draft.trim()} onClick={() => {
                  setFeedback(draft.trim());
                  openView("家庭档案");
                }}>确认并预览家庭档案 <ArrowRight /></Button>
              </div>
            )}
            {view === "家庭档案" && (
              <>
                <p className="mt-3 wrap-anywhere text-ink-2">{feedback}</p>
                <div className="notebook mt-4 border-l-2 border-brand bg-paper px-4 py-2 leading-8">
                  <p>3x − 6 = 9</p>
                  <p>3x = 9 <strong className="text-brand">+ 6</strong>　<span className="text-sm text-ink-2">等式两边同时加 6</span></p>
                  <p>x = 5</p>
                </div>
                <p className="mt-4"><strong className="text-mark">下节准备　</strong>带上订正后的练习册。</p>
                <button className="mt-2 inline-flex min-h-11 items-center gap-2 font-medium text-brand" onClick={() => openView("随堂练习")}>
                  试做一道题 <ArrowRight className="size-4" />
                </button>
              </>
            )}
            {view === "随堂练习" && (
              <div className="mt-6">
                <p>若 2x − 4 = 10，x 等于多少？</p>
                <div className="my-5 flex gap-2">
                  {[3, 5, 7].map((value) => (
                    <Button key={value} className="flex-1 px-2" onClick={() => setAnswer(value)} aria-pressed={answer === value}
                      variant={answer === value ? "default" : "outline"}>x = {value}</Button>
                  ))}
                </div>
                <p role="status" className={answer === 7 ? "text-success" : "text-ink-2"}>
                  {answer === 7 ? "答对了！两边同时加 4，得到 2x = 14，再除以 2。" :
                    answer !== undefined ? "再试一次。先在等式两边同时加 4，看看右边是多少。" : "选出答案，查看解题提示。"}
                </p>
                <button className="mt-4 min-h-11 text-brand" onClick={() => openView("家庭档案")}>回看课堂例题</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function RequestForm({ requestKey }: { requestKey: string }) {
  const [state, submit, pending] = useActionState(requestDemo, {});
  const [organization, setOrganization] = useState("");
  const [contact, setContact] = useState("");
  const [topic, setTopic] = useState("排课与改课");
  if (state.ok) return (
    <div role="status" className="min-h-72 rounded-xl bg-paper p-7">
      <CheckCircle2 className="size-8 text-success" />
      <h3 className="mt-4 text-xl font-semibold">已收到预约</h3>
      <p className="mt-2 text-ink-2">您选择了「{topic}」，工作人员将通过您留下的联系方式约定时间。</p>
      <a href="#course" className="mt-6 inline-flex min-h-11 items-center gap-2 text-brand">回到课堂体验 <ArrowRight className="size-4" /></a>
    </div>
  );
  return (
    <form action={submit} className="space-y-5">
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="机构名称" htmlFor="organization">
          <input className="field" name="organization" id="organization" autoComplete="organization" required maxLength={60}
            value={organization} onChange={(event) => setOrganization(event.target.value)} />
        </Field>
        <Field label="微信号或联系电话" htmlFor="contact">
          <input className="field" name="contact" id="contact" minLength={5} maxLength={80} required
            value={contact} onChange={(event) => setContact(event.target.value)} />
        </Field>
      </div>
      <Field label="想了解的场景" htmlFor="topic">
        <select id="topic" className="field" name="topic" value={topic} onChange={(event) => setTopic(event.target.value)}>
          <option>排课与改课</option><option>课后反馈</option><option>学习报告</option><option>复习备课</option>
        </select>
      </Field>
      <p className="text-sm text-ink-2">仅用于联系演示，请勿填写学生信息。</p>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>{pending ? "提交中…" : "提交预约"} <ArrowRight /></Button>
    </form>
  );
}
