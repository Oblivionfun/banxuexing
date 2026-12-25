import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";
import type { SkipReason } from "@/lib/schedule-check";
import type { ScheduleOutcome } from "@/lib/services/schedule";
import { formatDateWithWeekday, formatTimeRange, formatWeekRange } from "@/lib/time";

const skipLabels: Record<SkipReason, string> = {
  unknown_subject: "科目已移除",
  duplicate: "课表中已有这节课",
  conflict: "与已有课程时间冲突",
  break: "课间休息不足 15 分钟",
  availability: "师生可上课时间已变化",
  duration: "每节课时长已变化",
  daily: "当天已排该科目或已排满 4 节",
  weekly: "该科目本周已排满",
};

export function WriteResult({ result, copy = false }: { result: ScheduleOutcome; copy?: boolean }) {
  if ("error" in result) return <p role="alert" className="text-danger">{result.error}</p>;
  const { week, created, skipped } = result;
  return (
    <div
      role="status"
      className={cn(
        "rounded-lg px-4 pt-3 pb-1 text-sm",
        skipped.length ? "bg-warning-tint text-warning" : "bg-success-tint text-success",
      )}
    >
      <p className="font-semibold">
        {copy ? "已复制" : "已加入"} {created} 节课{skipped.length ? `，跳过 ${skipped.length} 节` : ""}
      </p>
      {skipped.length > 0 ? (
        <>
          <ul className="my-2 space-y-1.5 text-ink-2">
            {skipped.map((slot, index) => (
              <li key={index} className="flex flex-wrap gap-x-2">
                <span className="tabular">{formatDateWithWeekday(slot.date)} {formatTimeRange(slot.startTime, slot.endTime)}</span>
                <span className="break-all">{slot.subjectName} · {skipLabels[slot.reason]}</span>
              </li>
            ))}
          </ul>
          <p>{copy ? "已保留原有课程，可到目标周调整时间。" : "核对时段后重新生成，只补排本周缺少的课程。"}</p>
        </>
      ) : null}
      <Link
        className="inline-flex min-h-11 items-center gap-1.5 font-medium text-brand hover:underline"
        href={`/admin/lessons?w=${week}`}
      >
        查看 {formatWeekRange(week)} 课表<ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
