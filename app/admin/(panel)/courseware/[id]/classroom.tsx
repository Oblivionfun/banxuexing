"use client";

import { useEffect, useState, useTransition } from "react";
import { classroomAction } from "@/app/admin/courseware-actions";
import { Button } from "@/components/ui/button";

type Job = NonNullable<Awaited<ReturnType<typeof classroomAction>>["job"]>;
const messages = { queued: "已进入队列", running: "正在生成课堂", failed: "任务失败，请前往 OpenMAIC 查看原因或重试。", succeeded: "课堂已生成" };

export function Classroom({ id, mode, hasJob }: { id: number; mode?: "local" | "cloud"; hasJob: boolean }) {
  const enabled = !!mode;
  const destination = mode === "cloud" ? "open.maic.chat" : "同机 OpenMAIC 服务及其配置的模型";
  const [job, setJob] = useState<Job>();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const submitted = hasJob || !!job;
  useEffect(() => {
    if (!enabled || !submitted || error || job?.status === "failed" || job?.status === "succeeded") return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await classroomAction({ id, submit: false });
        if (!active) return;
        if (result.job) setJob(result.job);
        else setError(result.error);
      } catch { if (active) setError("查询中断，稍后可继续查询。"); }
    }, job ? 10_000 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [id, enabled, submitted, job, error]);

  function submit() {
    if (!window.confirm(`是否已完成脱敏？将把版本 #${id} 的标题、正文、解析及已填写的学生原答和错因发送至 ${destination}，可能消耗生成额度。`)) return;
    start(async () => {
      try {
        const result = await classroomAction({ id, submit: true });
        if (result.job) { setJob(result.job); setError(""); }
        else setError(result.error);
      } catch { setError("未收到提交结果，请先在 OpenMAIC 核实。"); }
    });
  }

  return <section className="space-y-3 rounded-lg border border-rule bg-surface p-5">
    <h2 className="text-lg font-semibold">OpenMAIC 互动课堂</h2>
    {!enabled ? <p className="text-ink-2">尚未配置互动课堂服务。下载 PPTX 使用本站的 OpenMAIC 导出器，无需提交到互动课堂。</p> : <>
      <p className="text-ink-2">由 {destination} 生成，需在原平台核对。结果仅教务可见，不随课件发布。</p>
      {!submitted && <Button disabled={pending} onClick={submit}>{pending ? "提交中…" : "生成互动课堂"}</Button>}
      {submitted && !error && <p role="status">{job ? messages[job.status] : "查询中…"}</p>}
      {error && <p role="alert">{error}</p>}
      {error && submitted && <Button variant="outline" onClick={() => setError("")}>继续查询</Button>}
      {job?.warning && <p className="text-warning">{job.warning}</p>}
      {job?.classroomId && !job.url && <p>在同机课堂库核对 · {job.classroomId}</p>}
      {job?.url && <a className="block py-3 font-medium text-brand" href={job.url} rel="noreferrer" target="_blank">在 OpenMAIC 核对课堂 ↗</a>}
    </>}
  </section>;
}
