"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { notifyAction, previewNotifyAction, type NotifyPreview } from "../notify-actions";

export function NotifyButton({
  kind,
  id,
  notifiedAt,
  disabledReason,
}: {
  kind: "lesson" | "set";
  id: number;
  notifiedAt?: Date | null;
  disabledReason?: string;
}) {
  const reasonId = useId();
  const [preview, setPreview] = useState<NotifyPreview | null>(null);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const requestId = useRef(0);

  async function changeOpen(next: boolean) {
    if (sending || (next && disabledReason)) return;
    setOpen(next);
    const request = ++requestId.current;
    if (!next) return;
    setPreview(null);
    try {
      const result = await previewNotifyAction({ kind, id });
      if (request === requestId.current) setPreview(result);
    } catch {
      if (request === requestId.current) setPreview({ ok: false, error: "无法加载预览，请检查网络后重试。" });
    }
  }

  async function send() {
    if (disabledReason || sending || !preview?.ok || !preview.configured) return;
    setSending(true);
    try {
      const result = await notifyAction({ kind, id, version: preview.version, confirm: true });
      if (result.error) {
        setPreview({ ok: false, error: result.error });
        return;
      }
      setOpen(false);
      toast.success(result.message);
    } catch {
      setPreview({ ok: false, error: "未能确认发送结果，请先在企业微信群核实，避免重复推送。" });
    } finally {
      setSending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={Boolean(disabledReason) || sending}
          aria-describedby={disabledReason ? reasonId : undefined}
        >
          <Send />
          {notifiedAt ? "再次推送到群" : "推送到企业微信群"}
        </Button>
      </AlertDialogTrigger>
      {disabledReason && <span id={reasonId} className="text-sm text-ink-2">{disabledReason}</span>}
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>确认推送到企业微信群？</AlertDialogTitle>
          <AlertDialogDescription>
            {kind === "lesson" ? "课程纪要" : "资料册信息"}和档案链接将发送到设置中绑定的群，群成员可打开链接查看档案。
          </AlertDialogDescription>
        </AlertDialogHeader>
        {!preview ? <p role="status" className="text-sm text-ink-2">正在读取已保存的内容…</p>
          : !preview.ok ? <p role="alert" className="text-sm text-danger">{preview.error}</p>
          : (
            <>
              <div aria-label="推送预览" role="region" tabIndex={0}
                className="max-h-[38dvh] overflow-y-auto rounded-lg bg-paper p-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">
                {preview.text}
              </div>
              {preview.lastSent && (
                <p className="text-sm text-warning">上次已于 {preview.lastSent} 推送。再次发送会产生新消息。</p>
              )}
              {!preview.configured && <p className="text-sm text-warning">尚未配置可用的企业微信群机器人，当前无法发送。</p>}
            </>
          )}
        {disabledReason && <p role="alert" className="text-sm text-warning">{disabledReason}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={sending}>取消</AlertDialogCancel>
          {preview?.ok && !preview.configured ? (
            <Button asChild>
              <Link href="/admin/settings#webhook">前往设置</Link>
            </Button>
          ) : (
            <Button type="button" onClick={send} disabled={!preview?.ok || Boolean(disabledReason) || sending}>
              {sending ? "正在推送…" : "确认推送"}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
