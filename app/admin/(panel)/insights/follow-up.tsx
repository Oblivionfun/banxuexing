"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { arrangeFollowUp, finishFollowUp } from "@/app/admin/insight-actions";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/time";
import type { StudySubject } from "@/lib/insights";
import type { FollowUp } from "@/lib/db/schema";

export type Seed = { subjectId: number; source: string; observation: string; action: string };
type Props = {
  subjects: StudySubject[];
  today: string;
  seed?: Seed;
  selected?: number;
  row?: FollowUp;
  label?: string;
  expanded?: boolean;
};

export function FollowForm({ subjects, today, seed, selected, row, label, expanded = false }: Props) {
  const [busy, start] = useTransition();
  const [error, report] = useState("");
  const [saved, tell] = useState(false);
  const router = useRouter();
  const ref = useRef<HTMLDetailsElement>(null);
  const values = row ?? seed;
  const baseId = values?.subjectId ?? selected;
  const fixed = subjects.find((s) => s.id === baseId);
  const [owner, setOwner] = useState(row?.owner ?? fixed?.teacherName ?? "");
  return (
    <div className="min-w-0">
      <details
        ref={ref}
        open={expanded}
        onToggle={(e) => {
          if (e.currentTarget.open) tell(false);
        }}
      >
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand">
          {row ? <ArrowUpRight className="size-4" /> : <Plus className="size-4" />}
          {label ?? (row ? "调整安排" : "新建跟进")}
        </summary>
        <form
          className="pt-1 pb-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget,
              data = new FormData(form);
            const payload = {
              id: row?.id,
              revision: row?.revision,
              subjectId: values?.subjectId ?? Number(data.get("subject")),
              source: values?.source ?? "",
              observation: data.get("observation"),
              action: data.get("action"),
              owner,
              due: data.get("due"),
              confirm: data.has("consent"),
            };
            report("");
            tell(false);
            start(async () => {
              try {
                const result = await arrangeFollowUp(payload);
                if (result.error) {
                  report(result.error);
                  return;
                }
                if (ref.current) ref.current.open = false;
                form.reset();
                setOwner(row?.owner ?? fixed?.teacherName ?? "");
                tell(true);
                router.refresh();
              } catch {
                report("保存中断，请刷新后查看跟进列表。");
              }
            });
          }}
        >
          <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-lg border border-rule bg-paper p-4">
            {values ? (
              <p className="text-sm text-ink-2">
                {fixed?.name}　{values.source ? "已关联依据 " + values.source : "教务观察"}
              </p>
            ) : (
              <label className="block">
                跟进科目
                <select
                  required
                  name="subject"
                  className="field mt-1"
                  defaultValue={baseId || ""}
                  onChange={(e) =>
                    setOwner(subjects.find((s) => s.id === Number(e.target.value))?.teacherName ?? "")
                  }
                >
                  <option value="" disabled>
                    选择科目
                  </option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              观察与依据
              <textarea
                name="observation"
                defaultValue={values?.observation ?? ""}
                maxLength={500}
                rows={3}
                className="field mt-1"
                required
                placeholder="记录具体表现或需要核实的问题"
              />
            </label>
            <label className="block">
              下一步怎么做
              <textarea
                name="action"
                defaultValue={values?.action ?? ""}
                maxLength={400}
                rows={3}
                className="field mt-1"
                required
                placeholder="写明怎么做，怎样检查效果"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="min-w-0">
                负责人
                <input
                  name="owner"
                  className="field mt-1"
                  required
                  maxLength={40}
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="教务或任课老师"
                />
              </label>
              <label className="min-w-0">
                跟进日期
                <input
                  type="date"
                  className="field mt-1 min-w-0 max-w-full"
                  required
                  name="due"
                  defaultValue={row?.due ?? addDays(today, 3)}
                />
              </label>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input className="size-4 shrink-0 accent-brand" type="checkbox" name="consent" required />
              已核对内容，仅在教务端记录
            </label>
            {error && (
              <p role="alert" className="text-danger">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "保存中…" : "保存跟进"}
            </Button>
            <p className="text-sm text-ink-2">负责人用于内部交接，不会自动发送消息。</p>
          </fieldset>
        </form>
      </details>
      {saved && (
        <p className="text-sm text-success" role="status">
          已保存。
          <a href="#follow" className="underline">
            查看跟进安排
          </a>
        </p>
      )}
    </div>
  );
}
export function CloseForm({ row }: { row: FollowUp }) {
  const [busy, start] = useTransition();
  const [error, report] = useState("");
  const router = useRouter();
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand">
        <Check className="size-4" />
        记录跟进结果
      </summary>
      <form
        className="pb-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          report("");
          start(async () => {
            try {
              const response = await finishFollowUp({
                id: row.id,
                revision: row.revision,
                outcome: data.get("outcome"),
                confirm: data.has("done"),
              });
              if (response.error) report(response.error);
              else router.refresh();
            } catch {
              report("请刷新后核对处理状态。");
            }
          });
        }}
      >
        <label className="block">
          实际结果
          <textarea
            className="field mt-1"
            required
            maxLength={500}
            rows={3}
            name="outcome"
            placeholder="采取了什么行动，学生表现如何，还有什么要继续跟进"
          />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input className="size-4 shrink-0 accent-brand" type="checkbox" name="done" required />
          已核对，转为已跟进
        </label>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <Button disabled={busy} type="submit">
          确认完成
        </Button>
      </form>
    </details>
  );
}
