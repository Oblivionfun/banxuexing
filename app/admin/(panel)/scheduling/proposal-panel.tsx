"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, ChevronLeft, ChevronRight, Wand2 } from "lucide-react";
import { Field } from "@/components/admin/field";
import { SubjectTag } from "@/components/subject-mark";
import { Button } from "@/components/ui/button";
import { addDays, formatDateWithWeekday, formatWeekRange, isDateString, weekStart } from "@/lib/time";
import {
  applyScheduleAction,
  generateScheduleAction,
  type ScheduleOutcome,
  type ScheduleProposal,
} from "../../schedule-actions";
import { WriteResult } from "./write-result";

export function ProposalPanel({
  defaultWeek,
  revision,
  studentCount,
  readyCount,
  subjectCount,
}: {
  defaultWeek: string;
  revision: string;
  studentCount: number;
  readyCount: number;
  subjectCount: number;
}) {
  const [date, setDate] = useState(defaultWeek);
  const [applying, setApplying] = useState(false);
  const week = isDateString(date) ? weekStart(date) : "";
  const missing = !studentCount ? "先填写学生时间" : !readyCount ? "先填写老师时间" : "";

  return (
    <section aria-labelledby="target-week" className="min-w-0">
      <div className="rounded-xl border border-rule bg-surface p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 text-sm text-ink-2">
          <h2 id="target-week" className="font-medium">目标周</h2>
          <span>北京时间</span>
        </div>

        <div className="my-2 flex items-center justify-between gap-1">
          <h3 className="tabular text-lg font-semibold text-ink sm:text-2xl" aria-live="polite">
            {week ? formatWeekRange(week) : "请选择日期"}
          </h3>
          <div className="flex shrink-0">
            <Button
              type="button" size="icon" variant="ghost" aria-label="上一周"
              disabled={!week || applying} onClick={() => setDate(addDays(week, -7))}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button" size="icon" variant="ghost" aria-label="下一周"
              disabled={!week || applying} onClick={() => setDate(addDays(week, 7))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <Field label="选择目标周内的任意一天" htmlFor="week" className="min-w-0 grow">
            <input
              id="week" type="date" className="field tabular min-w-0" value={date} disabled={applying}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          {week ? (
            <Link className="inline-flex min-h-11 items-center text-sm text-brand hover:underline" href={`/admin/lessons?w=${week}`}>
              查看已有课程
            </Link>
          ) : null}
        </div>

        <div className="mt-4 mb-3 flex flex-wrap items-center justify-between gap-x-2 border-t border-rule pt-3 text-sm text-ink-2">
          <p>学生 {studentCount} 个时段 · 已填教师时间 {readyCount}/{subjectCount} 科</p>
          {missing ? <a className="inline-flex min-h-11 items-center text-brand hover:underline" href="#availability">{missing}</a> : null}
        </div>

        {/* 换周会卸载整份建议，迟到的请求只能更新已卸载的实例。 */}
        <WeekProposal
          key={week}
          revision={revision}
          week={week}
          canGenerate={Boolean(week && !missing)}
          applying={applying}
          setApplying={setApplying}
        />
      </div>
    </section>
  );
}

function WeekProposal({ week, revision, canGenerate, applying, setApplying }: {
  week: string;
  revision: string;
  canGenerate: boolean;
  applying: boolean;
  setApplying: (value: boolean) => void;
}) {
  // 时段变化只淘汰未采用的建议。写入触发的页面刷新也可能带回新时段，应保留本次回执。
  const [draft, setDraft] = useState<(ScheduleProposal & { revision: string }) | null>(null);
  const proposal = draft?.revision === revision ? draft : null;
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [generating, setGenerating] = useState(false);
  const [outcome, setOutcome] = useState<ScheduleOutcome | null>(null);
  const report = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (outcome && report.current && report.current.getBoundingClientRect().top < 0) {
      report.current.focus();
    }
  }, [outcome]);

  async function generate() {
    if (!canGenerate || generating || applying) return;
    setGenerating(true);
    setDraft(null);
    setOutcome(null);
    try {
      const result = await generateScheduleAction(week);
      if (result.error || result.weekStart !== week) {
        setOutcome({ error: result.error || "目标周已变化，请重新生成" });
        return;
      }
      setDraft({ ...result, revision });
      setSelected(new Set(result.slots.map((_, index) => index)));
    } catch {
      setOutcome({ error: "生成建议失败，请检查网络后重试" });
    } finally {
      setGenerating(false);
    }
  }

  async function apply() {
    if (!proposal || proposal.weekStart !== week || applying || !selected.size) return;
    const slots = proposal.slots.filter((_, index) => selected.has(index))
      .map(({ subjectId, date, startTime, endTime }) => ({ subjectId, date, startTime, endTime }));
    setApplying(true);
    try {
      const result = await applyScheduleAction(week, slots);
      setOutcome(result);
      if (!("error" in result)) setDraft(null);
    } catch {
      setOutcome({ error: "未能确认写入结果，请先查看目标周课表，再重新生成" });
    } finally {
      setApplying(false);
    }
  }

  function toggle(index: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const days = [...new Set(proposal?.slots.map((slot) => slot.date))];
  const regenerate = proposal || outcome;
  return (
    <div className="space-y-5">
      <Button
        type="button" className="w-full" variant={regenerate ? "outline" : "default"}
        onClick={generate} disabled={!canGenerate || generating || applying}
      >
        <Wand2 />
        {generating ? "正在计算…" : regenerate ? "重新生成排课建议" : "生成排课建议"}
      </Button>
      {outcome ? <div ref={report} tabIndex={-1}><WriteResult result={outcome} /></div> : null}
      {proposal ? (
        <div className="space-y-4">
          <div>
            <h3 className="font-semibold text-ink" aria-live="polite">
              {formatWeekRange(week)} · 建议新增 {proposal.slots.length} 节
            </h3>
            <p className="mt-1 text-sm text-ink-2">课间至少 15 分钟，每天最多 4 节，同科每天最多 1 节。</p>
          </div>
          {proposal.slots.length === 0 ? (
            <p className="text-ink-2">{proposal.unmet.length ? "没有找到可排的时间。" : "本周已达到各科目标，无需补排。"}</p>
          ) : null}
          {days.map((day) => (
            <section key={day}>
              <h4 className="text-sm font-medium text-ink-2">{formatDateWithWeekday(day)}</h4>
              <ul className="mt-1 divide-y divide-rule border-y border-rule">
                {proposal.slots.map((slot, index) => slot.date === day && (
                  <li key={index}>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 py-1.5">
                      <input
                        type="checkbox" checked={selected.has(index)} disabled={applying}
                        onChange={() => toggle(index)} className="size-4 shrink-0 accent-[var(--brand)]"
                      />
                      <span className="tabular shrink-0 text-ink">{slot.startTime}–{slot.endTime}</span>
                      <SubjectTag name={slot.subjectName} hue={slot.hue} className="break-all" />
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {proposal.unmet.length > 0 ? (
            <details className="rounded-lg bg-warning-tint px-3 text-sm text-warning" open={!proposal.slots.length}>
              <summary className="cursor-pointer py-3 font-medium">{proposal.unmet.length} 科未排满，查看原因</summary>
              <ul className="divide-y divide-rule pb-1">
                {proposal.unmet.map((item) => (
                  <li key={item.subjectId}>
                    <a
                      href={`#subject-${item.subjectId}`}
                      className="flex min-h-11 flex-wrap content-center gap-x-2 py-1.5 hover:underline"
                      onClick={() => {
                        const element = document.getElementById(`subject-${item.subjectId}`);
                        if (element instanceof HTMLDetailsElement) element.open = true;
                      }}
                    >
                      <span className="font-medium">{item.name}还差 {item.missing} 节</span>
                      <span>{item.reason}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {proposal.slots.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={apply} disabled={applying || selected.size === 0}>
                <CalendarCheck />{applying ? "正在加入…" : `把选中的 ${selected.size} 节加入课表`}
              </Button>
              <Button type="button" variant="ghost" disabled={applying} onClick={() => setDraft(null)}>
                取消
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
