import type { WeeklyWindow } from "@/lib/scheduler";
import { formatTimeRange, weekdayNameFromIso } from "@/lib/time";

/** 相邻日期有完全相同的多段时间时合并显示，避免把不连续的开放日误报为连续。 */
export function summarizeWindows(windows: WeeklyWindow[]) {
  const groups: { start: number; end: number; times: string }[] = [];
  for (let day = 1; day <= 7; day++) {
    const times = windows.filter((row) => row.weekday === day)
      .map((row) => formatTimeRange(row.startTime, row.endTime)).sort().join("、");
    if (!times) continue;
    const prev = groups.at(-1);
    if (prev && prev.end === day - 1 && prev.times === times) prev.end = day;
    else groups.push({ start: day, end: day, times });
  }
  return groups.map(({ start, end, times }) => ({
    days: start === end ? weekdayNameFromIso(start) : `${weekdayNameFromIso(start)}至${weekdayNameFromIso(end)}`,
    times,
  }));
}
