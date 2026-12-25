"use client";

import { useState, useTransition } from "react";
import { Plus, Undo2, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { WindowResult } from "@/lib/availability";
import { formatTimeRange, weekdayNameFromIso } from "@/lib/time";

type WindowRow = { id: number; weekday: number; startTime: string; endTime: string };

function rangeName(row: WindowRow) {
  return `${weekdayNameFromIso(row.weekday)} ${formatTimeRange(row.startTime, row.endTime)}`;
}

export function AvailabilityEditor({
  owner,
  windows,
  addAction,
  removeAction,
  emptyText = "还没有填写",
}: {
  owner: string;
  windows: WindowRow[];
  addAction: (formData: FormData) => Promise<WindowResult>;
  removeAction: (id: number) => Promise<WindowResult>;
  emptyText?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [deleted, setDeleted] = useState<WindowRow | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [weekday, setWeekday] = useState("3");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");

  function save(request: () => Promise<WindowResult>, success: string, removed: WindowRow | null = null) {
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        const result = await request();
        if (result.error) {
          setError(result.error);
          return;
        }
        setDeleted(removed);
        setMessage(success);
      } catch {
        setError("未能确认保存结果，请刷新核对后再试");
      }
    });
  }

  function restore(row: WindowRow) {
    const data = new FormData();
    data.set("weekday", String(row.weekday));
    data.set("startTime", row.startTime);
    data.set("endTime", row.endTime);
    save(() => addAction(data), `已恢复 ${rangeName(row)}`);
  }

  return (
    <div className="@container space-y-3">
      {windows.length === 0 ? (
        <p className="text-sm text-ink-3">{emptyText}</p>
      ) : (
        <ul aria-label={`${owner}的可上课时间`} className="grid gap-2 @md:grid-cols-2 @2xl:grid-cols-3">
          {windows.map((row) => (
            <li key={row.id} className="flex items-center gap-2 rounded-lg border border-rule bg-surface pl-3">
              <span className="text-sm text-ink-2">{weekdayNameFromIso(row.weekday)}</span>
              <span className="tabular text-ink">{formatTimeRange(row.startTime, row.endTime)}</span>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={pending}
                    aria-label={`删除 ${owner} ${rangeName(row)}`}
                    className="ml-auto text-ink-3 hover:text-danger"
                  >
                    <X />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent size="sm">
                  <AlertDialogHeader>
                    <AlertDialogTitle>删除{owner}的这个时段？</AlertDialogTitle>
                    <AlertDialogDescription>
                      每{rangeName(row)}（北京时间）将从可上课时间中移除。已排好的课程不受影响。
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => save(() => removeAction(row.id), "", row)}
                    >
                      确认删除
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      )}
      {deleted ? (
        <div className="flex flex-wrap items-center justify-between rounded-lg bg-paper pl-3 text-sm text-ink-2">
          <span role="status">已删除 {rangeName(deleted)}</span>
          <Button type="button" variant="ghost" className="text-brand" disabled={pending} onClick={() => restore(deleted)}>
            <Undo2 />撤销删除
          </Button>
        </div>
      ) : null}
      <form
        aria-label={`添加${owner}的可上课时间`}
        className="grid grid-cols-2 items-end gap-2 @lg:grid-cols-[6rem_1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          save(() => addAction(data), `已保存 ${weekdayNameFromIso(Number(weekday))} ${formatTimeRange(startTime, endTime)}`);
        }}
      >
        <label className="col-span-2 min-w-0 space-y-1 @lg:col-span-1">
          <span className="block text-sm text-ink-2">星期</span>
          <select name="weekday" className="field" value={weekday} disabled={pending} onChange={(e) => setWeekday(e.target.value)}>
            {[1, 2, 3, 4, 5, 6, 7].map((day) => (
              <option key={day} value={day}>{weekdayNameFromIso(day)}</option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-sm text-ink-2">开始时间</span>
          <input
            name="startTime" type="time" step={1800} required className="field tabular min-w-0 px-2"
            value={startTime} disabled={pending} onChange={(e) => setStartTime(e.target.value)}
          />
        </label>
        <label className="min-w-0 space-y-1">
          <span className="block text-sm text-ink-2">结束时间</span>
          <input
            name="endTime" type="time" step={1800} required className="field tabular min-w-0 px-2"
            value={endTime} disabled={pending} onChange={(e) => setEndTime(e.target.value)}
          />
        </label>
        <Button type="submit" className="col-span-2 mt-1 @lg:col-span-1" disabled={pending}>
          <Plus />添加时段
        </Button>
      </form>
      <div aria-live="polite" className="text-sm empty:hidden">
        {pending ? <p className="text-ink-2">正在保存…</p> : null}
        {error ? <p role="alert" className="text-danger">{error}</p> : null}
        {message ? <p className="text-success">{message}</p> : null}
      </div>
    </div>
  );
}
