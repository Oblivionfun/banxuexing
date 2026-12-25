"use client";

import { useState, useTransition } from "react";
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
import type { ScheduleOutcome } from "@/lib/services/schedule";
import { addDays, formatWeekRange } from "@/lib/time";
import { copyWeekAction } from "../../actions";
import { WriteResult } from "../scheduling/write-result";

export function CopyWeek({ start }: { start: string }) {
  const [outcome, setOutcome] = useState<ScheduleOutcome | null>(null);
  const [pending, startTransition] = useTransition();

  function copy(from: string, to: string) {
    setOutcome(null);
    startTransition(async () => {
      try {
        setOutcome(await copyWeekAction(from, to));
      } catch {
        setOutcome({ error: "未能确认复制结果，请刷新后核对目标周" });
      }
    });
  }

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap gap-2">
        {[
          { from: addDays(start, -7), to: start, label: "复制上周课表到这周" },
          { from: start, to: addDays(start, 7), label: "复制这周课表到下周" },
        ].map(({ from, to, label }) => (
          <AlertDialog key={to}>
            <AlertDialogTrigger asChild>
              <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={pending}>
                {label}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>复制到 {formatWeekRange(to)}？</AlertDialogTitle>
                <AlertDialogDescription>
                  将 {formatWeekRange(from)} 的科目和上课时间复制到目标周。已取消的课程、重复或时间重叠的课程都会跳过。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction onClick={() => copy(from, to)}>确认复制</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ))}
      </div>
      {pending ? <p role="status" className="text-sm text-ink-2">正在复制…</p> : null}
      {outcome ? <WriteResult result={outcome} copy /> : null}
    </div>
  );
}
