"use client";
import { useState, useTransition } from "react";
import { BookOpenCheck, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestStudyBrief } from "@/app/admin/insight-actions";
import { briefModes, type Excerpt, type Advice } from "@/lib/insight-brief";
import type { StudyWindow, StudySubject } from "@/lib/insights";
import { FollowForm } from "./follow-up";

type Props = {
  scope: StudyWindow;
  subjects: StudySubject[];
  today: string;
  model: { host: string; model: string };
  items: Excerpt[];
};
export function Brief({ scope, subjects, today, model, items }: Props) {
  const [selected, pick] = useState<string[]>(() => items.slice(0, 6).map((x) => x.key));
  const [goal, setGoal] = useState<string>(briefModes[0]);
  const [plans, show] = useState<Advice[]>([]);
  const [error, report] = useState("");
  const [query, search] = useState("");
  const [consent, allow] = useState(false);
  const [pending, start] = useTransition();
  function update(keys: string[]) {
    pick(keys);
    allow(false);
    show([]);
    report("");
  }
  const chosen = items.filter((x) => selected.includes(x.key));
  function ask() {
    show([]);
    report("");
    start(async () => {
      try {
        const result = await requestStudyBrief({ scope, goal, selected: chosen, confirm: consent });
        if (!result.plans) report(result.error ?? "未取得研判。");
        else show(result.plans);
      } catch {
        report("连接中断，请稍后再试。");
      } finally {
        allow(false);
      }
    });
  }
  const visible = items.filter((x) => (x.subject + x.type + x.text + x.day).includes(query.trim()));
  return (
    <details className="group rounded-xl border border-rule bg-surface">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 sm:px-5">
        <BookOpenCheck className="size-5 shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">AI 教研建议</span>
          <span className="mt-0.5 block text-sm text-ink-2">
            {model.model ? "选取依据，生成核实问题和复查方法" : "当前使用档案数据和本地统计，模型未配置"}
          </span>
        </span>
        <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div id="brief" className="min-w-0 scroll-mt-40 border-t border-rule p-4 sm:p-5">
        {!model.model ? (
          <p className="text-ink-2">主站配置教学模型后可按所选记录生成教研草稿。成绩分析与跟进安排始终可用。</p>
        ) : !items.length ? (
          <p className="text-ink-2">当前范围内还没有已分科的反馈、笔记或测评，请调整日期或补充材料。</p>
        ) : (
          <>
            <fieldset className="min-w-0 space-y-3" disabled={pending}>
              <label className="block">
                研讨重点
                <select
                  className="field mt-1"
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value);
                    update(selected);
                  }}
                >
                  {briefModes.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                选取依据　{selected.length} / 12
                <input
                  type="search"
                  aria-label="查找教研依据"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="按日期、科目或知识点找记录"
                  className="field mt-1"
                />
              </label>
              <div className="flex flex-wrap gap-3 text-sm font-medium text-brand">
                <button className="min-h-11" onClick={() => update(visible.slice(0, 12).map((x) => x.key))}>
                  选取匹配的最近 12 条
                </button>
                <button
                  className="min-h-11"
                  onClick={() => {
                    update([]);
                    search("");
                  }}
                >
                  清空选择
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto rounded-lg border border-rule">
                {visible.map((x) => (
                  <label
                    key={x.key}
                    className="flex min-h-11 cursor-pointer items-start gap-2 border-b border-rule p-3 last:border-b-0 has-checked:bg-brand-tint"
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-brand"
                      disabled={!selected.includes(x.key) && selected.length >= 12}
                      checked={selected.includes(x.key)}
                      onChange={(e) =>
                        update(e.target.checked ? [...selected, x.key] : selected.filter((k) => k !== x.key))
                      }
                    />
                    <span className="min-w-0 text-sm wrap-anywhere">
                      <span className="block font-semibold">
                        {x.day}　{x.subject} · {x.type}
                      </span>
                      {x.text}
                    </span>
                  </label>
                ))}
                {!visible.length && <p className="p-3 text-ink-2">没有匹配记录。</p>}
              </div>
              {query && (
                <button className="min-h-11 text-sm text-brand" onClick={() => search("")}>
                  清除搜索，核对全部勾选
                </button>
              )}
              <details>
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand">
                  预览本次发送的全部 {chosen.length} 条节选
                </summary>
                <ol className="list-decimal space-y-3 pl-5 text-sm">
                  {chosen.map((x) => (
                    <li className="wrap-anywhere" key={x.key}>
                      {x.day} {x.subject} · {x.type}　{x.text}
                    </li>
                  ))}
                </ol>
              </details>
              <p className="text-sm text-ink-2 wrap-anywhere">
                {model.host} · {model.model}
                　只发送所选节选及研讨重点，最多三次模型调用。教务备注与跟进记录不随附。
              </p>
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  className="size-4 shrink-0 accent-brand"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => allow(e.target.checked)}
                />
                已核对脱敏内容并获授权，同意发送和使用模型额度
              </label>
              <Button onClick={ask} disabled={pending || !consent || !chosen.length}>
                {pending ? "正在分析与复核…" : "生成教研建议"}
              </Button>
            </fieldset>
            {error && (
              <p role="alert" className="mt-3 text-danger">
                {error}
              </p>
            )}
            {plans.length > 0 && (
              <div className="mt-4 space-y-4">
                <h3 className="font-semibold" role="status">
                  建议草稿 · 尚未写入
                </h3>
                {plans.map((plan) => {
                  const row = items.find((x) => x.key === plan.key && x.text === plan.quote);
                  if (!row) return null;
                  const subject = subjects.find((s) => s.id === row.subjectId);
                  return (
                    <section key={row.key} className="space-y-2 border-t border-rule pt-4 wrap-anywhere">
                      <a
                        className="inline-flex min-h-11 items-center text-sm font-medium text-brand"
                        href={"#record-" + row.key}
                      >
                        查看依据 · {row.day} {row.subject} {row.type} →
                      </a>
                      <blockquote className="border-l-2 border-brand pl-3 text-sm text-ink-2">
                        {plan.quote}
                      </blockquote>
                      <h4 className="font-semibold">{plan.question}</h4>
                      <p>{plan.action}</p>
                      <p className="text-ink-2">复查　{plan.check}</p>
                      {subject && (
                        <FollowForm
                          today={today}
                          subjects={subjects}
                          label="核对并安排跟进"
                          seed={{
                            subjectId: subject.id,
                            source: row.key,
                            observation: plan.question,
                            action: plan.action + "\n复查　" + plan.check,
                          }}
                        />
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
