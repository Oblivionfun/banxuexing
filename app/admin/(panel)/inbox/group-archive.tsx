import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { setAutoPaused } from "@/app/admin/local-sync-actions";
import { groupSyncCounts, listGroupEntries, groupWorkerStatus } from "@/lib/queries";
import { formatDateTime } from "@/lib/time";
import type { localReader } from "@/lib/services/local-sync";
import { LocalSync, RefreshArchive } from "./local-sync";

const labels: Record<string, string> = {
  assignment: "作业", feedback: "课后反馈", plan: "课前计划",
  schedule: "排课消息", correction: "更正通知", other: "其他文字",
};

function WorkerState() {
  const { paused, state, lastOk, lastAdded, counts, trusted } = groupWorkerStatus();
  const online = process.env.BXX_AUTO_REMOTE === "1";
  const reader = process.env.BXX_READER_NAME;
  return <div className="rounded-lg border border-rule bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{state}</h2>
      <form action={setAutoPaused}>
        <input type="hidden" name="paused" value={paused ? "0" : "1"} />
        <Button type="submit" variant="outline">{paused ? "恢复同步" : "暂停同步"}</Button>
      </form>
    </div>
    <p className="mt-2 text-sm text-ink-2">{online ? "本机分拣后自动同步线上档案" : "仅计入本机档案"} · {lastOk ? "最近成功读取 " + formatDateTime(new Date(lastOk)) : "尚无成功读取记录"}</p>
    {counts && <p className="mt-2 text-sm text-brand">本轮匹配 {counts.matched} 条 · 连续读到 {counts.stable} 条 · 新增 {counts.added} 条</p>}
    {!!lastAdded && <p className="mt-2 text-sm text-ink-2">最近自动新增 {formatDateTime(new Date(lastAdded))}</p>}
    {trusted === false && <p className="mt-2 text-sm text-warning">请在系统设置的「隐私与安全」里允许 <strong>{reader && /^visible-text-[a-f0-9]{10}$/.test(reader) ? reader : "启动时显示的读取器"}</strong> 使用辅助功能。请核对名称末尾的版本号。</p>}
    <p className="mt-2 text-sm text-ink-2">后台每 30 秒尝试读取一次。企微需已登录，保持目标群窗口可见。无法读取的时段可能漏收。</p>
    <RefreshArchive />
  </div>;
}

export function GroupArchive({ local }: { local: ReturnType<typeof localReader> }) {
  const { total, queued } = groupSyncCounts();
  const entries = listGroupEntries();
  const days = Map.groupBy(entries, entry => entry.day);
  return <>
    <PageHeader title="群消息自动归档"
      description="按日期和科目自动分拣。作业直接进入查看端，反馈、排课消息和更正记入教务记录，不会增加课时。"
      actions={!local && <Button asChild variant="outline"><Link href="/admin/inbox">待确认箱</Link></Button>} />
    <div className={local ? "grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "max-w-3xl"}>
      {local && <aside className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
        {local.target && <WorkerState />}
        <LocalSync target={local.target} directAvailable={groupWorkerStatus().trusted ?? (process.env.BXX_AX_AVAILABLE === "1")} />
      </aside>}
      <section className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
        <div className="flex flex-wrap items-baseline gap-x-3 border-b border-rule pb-3">
          <h2 className="font-semibold">已归档 {total} 条消息</h2>
          {queued > 0 && <span className="text-sm text-warning">{queued} 条等待同步线上</span>}
          {!!entries.length && <Link href="/assignments#group-assignments" className="ml-auto py-2 text-sm font-medium text-brand">查看群作业</Link>}
        </div>
        {!entries.length && <p className="text-ink-2">暂时没有归档记录。收到教学消息后会自动出现在这里。</p>}
        {Array.from(days, ([day, items]) => <article key={day} className="overflow-hidden rounded-lg border border-rule bg-surface">
          <header className="flex items-center justify-between gap-3 bg-secondary px-4 py-3">
            <h3 className="tabular font-medium">{day}</h3>
            <span className="text-sm text-ink-2">作业 {items.filter(e => e.kind === "assignment" && !e.cancelledBy).length} 项</span>
          </header>
          <ul className="divide-y divide-rule px-4">{items.map(e => <li key={e.id} className="py-3 wrap-anywhere">
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-2">
              <span className="font-medium text-brand">{e.subject} {labels[e.kind]}</span>
              {!!e.cancelledBy && <span>已取消</span>}
              {e.due && <span>截止 {e.due}</span>}
              {local && <span className="ml-auto">{e.delivery === "synced" ? "已同步" : e.delivery === "queued" ? "同步中" : "仅本机"}</span>}
            </p>
            <p className={"mt-1 whitespace-pre-wrap" + (e.cancelledBy ? " text-ink-2 line-through" : "")}>{e.text}</p>
          </li>)}</ul>
        </article>)}
        {entries.length === 200 && <p className="text-sm text-ink-2">这里只展示最近 200 项。</p>}
      </section>
    </div>
  </>;
}
