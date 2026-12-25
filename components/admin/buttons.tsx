"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

type ButtonProps = React.ComponentProps<typeof Button>;

export function SubmitButton({
  children,
  pendingText = "正在保存…",
  ...props
}: ButtonProps & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled}>
      {pending ? pendingText : children}
    </Button>
  );
}

function isRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

/** 需要二次确认的操作显式传 confirm；仅破坏性操作使用警示色。 */
export function ActionButton({
  action,
  children,
  confirm,
  successMessage,
  variant = "outline",
  size = "sm",
  className,
  "aria-label": ariaLabel,
}: {
  action: () => Promise<{ error?: string; message?: string } | void>;
  children: ReactNode;
  confirm?: { title: string; description: string; confirmText: string; destructive?: boolean };
  successMessage?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
  "aria-label"?: string;
}) {
  const [pending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      try {
        const result = await action();
        if (result && "error" in result && result.error) {
          toast.error(result.error);
          return;
        }
        const message = (result && "message" in result && result.message) || successMessage;
        if (message) toast.success(message);
      } catch (error) {
        if (isRedirectError(error)) throw error;
        toast.error("操作没有完成，请检查网络后重试");
      }
    });

  if (!confirm) {
    return (
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={pending}
        onClick={run}
        aria-label={ariaLabel}
      >
        {children}
      </Button>
    );
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size={size}
          className={className}
          disabled={pending}
          aria-label={ariaLabel}
        >
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
          <AlertDialogDescription>{confirm.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction onClick={run} variant={confirm.destructive || variant === "destructive" ? "destructive" : "default"}>
            {confirm.confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function CopyButton({ value, label = "复制链接" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement("textarea");
      const previous = document.activeElement;
      let ok = false;
      try {
        input.value = value;
        input.readOnly = true;
        input.className = "fixed top-0 left-0 opacity-0";
        document.body.appendChild(input);
        input.select();
        ok = document.execCommand("copy");
      } catch {
        // 浏览器也可能禁用旧版剪贴板接口。
      } finally {
        input.remove();
        if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
      }
      if (!ok) {
        setCopied(false);
        setManual(true);
        return;
      }
    }
    setCopied(true);
    toast.success("已复制，可以粘贴到微信群");
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <AlertDialog open={manual} onOpenChange={setManual}>
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        {copied ? <Check className="text-success" /> : <Copy />}
        {copied ? "已复制" : label}
      </Button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>请手动复制链接</AlertDialogTitle>
          <AlertDialogDescription>浏览器无法自动复制。点选下方链接后长按复制，或按 Ctrl / ⌘ + C。</AlertDialogDescription>
        </AlertDialogHeader>
        <textarea
          className="field min-h-24"
          aria-label="待复制的链接"
          value={value}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
          onClick={(event) => event.currentTarget.select()}
        />
        <AlertDialogFooter>
          <AlertDialogCancel>关闭</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
