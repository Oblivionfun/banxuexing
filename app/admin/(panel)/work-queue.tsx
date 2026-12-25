"use client";

import Link from "next/link";
import { useState, useTransition, useRef } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, CheckCircle2, Inbox } from "lucide-react";
import { cn } from "cn";
import { SubjectTag } from "@/components/subject-mark";
import { Button } from "@/components/ui/button";
import { formatMonthDay, formatTimeRange } from "@/lib/time";
import { reconcileLessonAction } from "../reconcile-actions";

type Queue = "verify" | "notes";
type Row = {
  id: number; subject: string; hue: number; teacher: string; date: string; start: string; end: string;
  version: number; task: Queue; topic: string; written: boolean;
};

export function WorkQueue({ rows, since, inbox, initial, initialId, initialAll }: {
  rows: Row[]; since: string; inbox: number; initial: Queue; initialId?: number; initialAll: boolean;
}) {
  const [tab, setTab] = useState<Queue>(initial);
  const [all, setAll] = useState(initialAll);
  const [selected, setSelected] = useState<number | undefined>(initialId);
  const [choice, setChoice] = useState<"done" | "reschedule" | "cancelled" | null>(null);
  const [receipt, setReceipt] = useState<{ row: Row; message: string; done: boolean }>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const scope = rows.filter(row => all || row.date >= since);
  const items = scope.filter(row => row.task === tab);
  const current = items.find(row => row.id === selected) ?? items[0];
  const expanded = Boolean(selected && current || receipt);
  const count = (task: Queue) => scope.filter(row => row.task === task).length;
  const edit = (row: Row) => `/admin/lessons/${row.id}?from=${row.task}${all ? "&range=all" : ""}`;

  function select(id?: number) {
    setSelected(id);
    setChoice(null);
    setError("");
    setReceipt(undefined);
    requestAnimationFrame(() => {
      if (window.matchMedia("(min-width: 768px)").matches) return;
      const element = id ? detail.current : list.current;
      element?.focus({ preventScroll: true });
      element?.scrollIntoView({ block: "start" });
    });
  }

  function submit(row: Row) {
    if (!choice || choice === "reschedule" || pending) return;
    const status = choice;
    start(async () => {
      try {
        const result = await reconcileLessonAction({ id: row.id, version: row.version, status, confirm: true });
        if (result.ok) {
          setReceipt({ row, message: result.message, done: status === "done" });
          setChoice(null);
          setSelected(undefined);
        } else {
          setError(result.message);
          setChoice(null);
        }
      } catch {
        setError("未能确认保存结果，请刷新核对后再试。");
      }
    });
  }

  return <section aria-label="课程待办" className="overflow-clip rounded-lg border border-rule-strong bg-surface">
    <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-rule px-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6">
        {(["verify", "notes"] as const).map(key => <button key={key} type="button" aria-pressed={key === tab} disabled={pending}
          onClick={() => { setTab(key); select(); }}
          className="min-h-12 border-b-2 border-transparent text-sm font-medium text-ink-2 transition-colors hover:text-brand aria-pressed:border-brand aria-pressed:text-brand sm:text-base">
          {key === "verify" ? "待核实" : "已上待补"} <span className="tabular">{count(key)}</span>
        </button>)}
        <Link href="/admin/inbox" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand sm:text-base">
          <Inbox className="hidden size-4 sm:block" />待确认箱 {inbox}<ChevronRight className="size-4" />
        </Link>
      </div>
      <select className="min-h-11 text-sm text-ink-2" aria-label="课程范围" value={all ? "all" : "recent"} disabled={pending}
        onChange={e => { setAll(e.target.value === "all"); select(); }}>
        <option value="recent">近两周课程</option>
        <option value="all">全部历史课程</option>
      </select>
    </div>
    <div className="grid md:grid-cols-[minmax(0,1.2fr)_minmax(20rem,1fr)] xl:grid-cols-[minmax(0,1.5fr)_minmax(22rem,1fr)]">
      <div ref={list} tabIndex={-1} className={cn("min-w-0 focus:outline-none md:block", expanded && "hidden")}>
        <div className="flex items-center justify-between gap-2 px-4 pt-5 sm:px-5">
          <h2 className="font-semibold">{tab === "verify" ? "以下课程是否已上？" : "已上课，待补纪要"}</h2>
          <span className="text-sm text-ink-2">{all ? "全部" : formatMonthDay(since) + "起"}</span>
        </div>
        <p className="px-4 pt-1 pb-4 text-sm text-ink-2 sm:px-5">
          {tab === "verify" ? "只列出已过结束时间、仍在计划中的课程。" : "只列出已确认上课、尚未填写课后内容的课程。"}
        </p>
        <ul className="max-h-[54dvh] divide-y divide-rule overflow-y-auto border-t border-rule">
          {items.map(row => <li key={row.id}>
            <button type="button" disabled={pending} aria-pressed={!receipt && row.id === current?.id} onClick={() => select(row.id)}
              className="group flex min-h-16 w-full items-center gap-3 border-l-[3px] border-transparent px-3 py-3 text-left transition-colors hover:bg-paper md:aria-pressed:border-brand md:aria-pressed:bg-brand-tint sm:px-5">
              <span className="tabular w-15 shrink-0 font-medium">{row.date.slice(5).replace("-", "/")}
                {all && <span className="block text-sm text-ink-2">{row.date.slice(0, 4)}</span>}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <SubjectTag name={row.subject} hue={row.hue} />
                  <span className="tabular text-sm text-ink-2">{formatTimeRange(row.start, row.end)}</span>
                </span>
                {row.topic && <span className="mt-1 block truncate text-sm text-ink-2">{row.topic}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-sm font-medium text-brand">
                {tab === "verify" ? "核实" : "补纪要"}<ChevronRight className="size-4" />
              </span>
            </button>
          </li>)}
        </ul>
        {!items.length && <p className="px-5 py-6 text-ink-2">{all ? "目前" : "近两周"}没有{tab === "verify" ? "待核实课程" : "待补纪要"}。</p>}
        {!all && rows.some(row => row.task === tab && row.date < since) &&
          <button type="button" disabled={pending} onClick={() => { setAll(true); select(); }} className="min-h-12 px-5 text-sm font-medium text-brand">
            查看全部历史{tab === "verify" ? "待核实" : "待补纪要"}　{rows.filter(row => row.task === tab).length} →
          </button>}
      </div>
      <div ref={detail} tabIndex={-1} className={cn("min-w-0 bg-paper/65 px-4 pt-2 pb-6 focus:outline-none sm:px-6 md:block md:border-l md:border-rule md:pt-5", !expanded && "hidden")}>
        <button type="button" disabled={pending} onClick={() => select()} className="mb-1 flex min-h-11 items-center gap-1 text-sm text-brand md:hidden">
          <ChevronLeft className="size-4" />返回待办列表
        </button>
        {receipt ? <div role="status" className="reading-enter">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-success"><CheckCircle2 className="size-5" />已核实</h3>
          <p className="mt-3">{receipt.message}</p>
          <p className="mt-2 text-sm text-ink-2">课表已同步，未发送群消息。</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {items.length > 0 && <Button onClick={() => select(items[0].id)}>处理下一节<ArrowRight /></Button>}
            <Button asChild variant="outline"><Link href={edit(receipt.row)}>{receipt.done && !receipt.row.written ? "现在补纪要" : "查看课程"}</Link></Button>
          </div>
        </div> : current ? <div className="reading-enter" key={current.id}>
          <p className="tabular text-sm text-ink-2">{current.date}　{formatTimeRange(current.start, current.end)}</p>
          <h3 className="mt-1 text-lg font-semibold wrap-anywhere">{current.subject} · {current.topic || current.teacher || "课程详情"}</h3>
          {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
          {tab === "notes" ? <>
            <p className="mt-3 text-ink-2">课程已计入完成课时。可以补上课堂总结、作业或下节课准备。</p>
            <Button asChild className="mt-5"><Link href={edit(current) + "#summaryMd"}>录入课程纪要<ArrowRight /></Link></Button>
          </> : <>
            <p className="mt-2 text-sm text-ink-2">请先向授课老师核实。{current.written ? "已录入的纪要会保留。" : "当前还没有纪要。"}</p>
            <fieldset disabled={pending} className="mt-5">
              <legend className="mb-2 font-semibold">这节课的实际情况</legend>
              {(["done", "reschedule", "cancelled"] as const).map(value =>
                <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-rule py-2 has-checked:text-brand">
                  <input className="size-4 accent-brand" type="radio" name="decision" value={value}
                    checked={choice === value} onChange={() => { setChoice(value); setError(""); }} />
                  {value === "done" ? current.written ? "已上课，保留现有纪要" : "已上课，待补纪要" : value === "reschedule" ? "改期，重新选择时间" : "取消本节课"}
                </label>)}
            </fieldset>
            <p className="mt-3 min-h-10 text-sm text-ink-2" aria-live="polite">
              {choice === "cancelled" ? "课表将标记已取消，不计入完成课时。不会通知群聊。" :
                choice === "reschedule" ? "进入课程编辑，保存新时间后生效。" :
                choice === "done" ? "计入完成课时，保留现有记录。不会生成纪要或发送群消息。" :
                "未核实的课不计入已完成课时。"}
            </p>
            {choice === "reschedule" ? <Button asChild className="mt-3 w-full"><Link href={edit(current)}>去修改时间</Link></Button> :
              <Button type="button" className="mt-3 w-full" variant={choice === "cancelled" ? "destructive" : "default"}
                disabled={!choice || pending} onClick={() => submit(current)}>
                {pending ? "正在保存…" : choice === "cancelled" ? "确认取消本节课" : "确认本节状态"}
              </Button>}
          </>}
        </div> : <div className="py-2">
          <h3 className="font-semibold">下一步</h3>
          <Link className="mt-2 flex min-h-11 items-center gap-2 text-brand" href={inbox ? "/admin/inbox" : "/admin/scheduling"}>
            {inbox ? "核对收到的材料" : "查看排课安排"}<ArrowRight className="size-4" />
          </Link>
        </div>}
      </div>
    </div>
  </section>;
}
