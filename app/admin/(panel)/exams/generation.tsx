"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, CircleDashed, LoaderCircle, ShieldCheck } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ExamRequest } from "@/lib/exam";

export type Model = { model: string; vision: string; host: string };
export type Mode = Exclude<ExamRequest["mode"], "vision"> | "vector" | "diagram";
export type Request =
  | { action: Mode | "vision"; image?: string }
  | { action: "sample" | "clear" };

const titles = {
  ai: "生成专项卷", guided: "选择考点并组卷", vision: "识别本页", explain: "分步解题",
  variant: "换一道同类题", vector: "重新组卷", diagram: "画出坐标图", sample: "载入向量示例", clear: "清空材料",
};

export function ReviewRequest({ request, model, text, emphasis, replace, close, proceed, pending = false }: {
  request: Request | { action: "variant" };
  pending?: boolean;
  model: Model;
  text: string;
  emphasis: string;
  replace: boolean;
  close: () => void;
  proceed: () => void;
}) {
  const { action } = request;
  const vision = action === "vision";
  const remote = vision || action === "variant" || action === "ai" || action === "guided" || action === "explain";
  const reset = action === "sample" || action === "clear";
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) close(); }}>
      <DialogContent showCloseButton={!pending} className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg sm:p-6">
        <DialogTitle className="flex items-center gap-2 pr-9 text-lg font-semibold">
          {remote && <ShieldCheck className="size-5 text-brand" />} {titles[action]}
        </DialogTitle>
        <DialogDescription>
          {reset
            ? "将移除当前文字、命题要求和已选附件。原档案与已生成的草稿保持不变。"
            : remote
              ? (vision ? "只发送当前预览的这一页图片。" : action === "variant" ? "只发送本题的考点和题干，保留题型、难度与分值。" : "只发送下方文字，不含原始文件。") +
                "请确认已获授权，且已移除姓名、学校和联系方式。"
              : "这次计算在浏览器中完成。"}
        </DialogDescription>
        {action === "ai" && <p className="text-sm font-medium">单选 8 题　填空 4 题　解答 4 题</p>}
        {remote && (
          <>
            {!vision && (
              <div className="max-h-52 overflow-y-auto rounded-lg bg-paper p-3 whitespace-pre-wrap wrap-anywhere">
                {text}
                {action === "ai" && emphasis.trim() && <p className="mt-3 border-t border-rule pt-3 font-medium">命题要求　{emphasis}</p>}
              </div>
            )}
            <div className="space-y-1 text-sm text-ink-2">
              <p className="font-medium wrap-anywhere">{model.host} · {vision ? model.vision : model.model}</p>
              <p>本次将消耗模型额度。{vision ? "识别结果将追加至材料区。" : "生成结果仅供校对，不会自动发布。"}</p>
            </div>
          </>
        )}
        {replace && !vision && !reset && (
          <p className="text-warning">生成成功后将替换未保存的试卷，包含你对题目的修改。</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild><Button disabled={pending} variant="ghost">取消</Button></DialogClose>
          <Button disabled={pending} onClick={proceed}>
            {pending ? "正在换题…" : remote ? "确认发送" : reset ? (action === "clear" ? "确认清空" : "替换材料") : "确认替换"}
            {pending ? <LoaderCircle className="motion-safe:animate-spin" /> : <ArrowRight />}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function GenerationStatus({ action }: { action: ExamRequest["mode"] }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const name = { ai: "命制试卷", guided: "提炼考点", explain: "推导步骤", vision: "识别本页" }[action];
  const next = { ai: "校对试卷", guided: "校对试卷", explain: "核对解答", vision: "核对摘录" }[action];
  return (
    <div role="status" className="exam-arrive mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-4 text-sm sm:px-6">
      <div className="flex items-center gap-2 sm:gap-4">
        <Check className="size-4 text-success" />已确认
        <span className="h-px w-4 bg-rule-strong sm:w-10" />
        <span className="inline-flex items-center gap-1.5 font-semibold text-brand">
          <LoaderCircle className="size-4 motion-safe:animate-spin" />{name}
        </span>
        <span className="h-px w-4 bg-rule-strong sm:w-10" />
        <span className="inline-flex items-center gap-1.5 text-ink-3"><CircleDashed className="size-4" />{next}</span>
      </div>
      <span aria-live="off" className="tabular text-ink-2">已用 {elapsed} 秒</span>
    </div>
  );
}
