"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
} from "react";
import { AlertCircle, CheckCircle2, FileText, ImagePlus, Loader2, RotateCw, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES } from "@/lib/file-types";
import { formatBytes } from "@/lib/labels";
import { fileSizeError, summarizeUploads, type UploadStatus, type UploadSummary } from "@/lib/upload-queue";

export type UploadTarget = { setId: number } | { lessonId: number };

type Item = {
  key: string;
  file: File;
  status: UploadStatus;
  progress: number;
  error?: string;
  previewUrl?: string;
};

const CONCURRENCY = 3;
const MAX_ATTEMPTS = 3;

export class RetryableError extends Error {}

export function uploadOnce(
  file: File,
  target: UploadTarget,
  onProgress: (fraction: number) => void,
): Promise<{ duplicate: boolean }> {
  return new Promise((resolve, reject) => {
    const params = "setId" in target ? `setId=${target.setId}` : `lessonId=${target.lessonId}`;
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/upload?${params}`);
    xhr.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    xhr.setRequestHeader("x-file-size", String(file.size));
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.timeout = 10 * 60 * 1000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: { error?: string; duplicate?: boolean } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* 非 JSON 响应按状态码处理 */
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof body?.duplicate !== "boolean") reject(new RetryableError("未收到上传结果"));
        else resolve({ duplicate: body.duplicate });
        return;
      }
      const message = body.error ?? `上传失败（${xhr.status}）`;
      if (xhr.status === 401) {
        reject(new Error("登录已过期，请刷新页面重新输入口令"));
      } else if (xhr.status >= 500 || xhr.status === 408 || xhr.status === 429) {
        reject(new RetryableError(message));
      } else {
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new RetryableError("网络中断"));
    xhr.ontimeout = () => reject(new RetryableError("上传超时"));
    xhr.send(file);
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 从拖放数据里取出文件；文件夹浏览器给的不是真正文件，单独计数用于提示。 */
function filesFromDrop(transfer: DataTransfer): { files: File[]; folders: number } {
  const items = Array.from(transfer.items ?? []);
  if (items.length === 0) return { files: Array.from(transfer.files), folders: 0 };
  const files: File[] = [];
  let folders = 0;
  for (const item of items) {
    if (item.kind !== "file") continue;
    let directory = false;
    try {
      directory = Boolean(item.webkitGetAsEntry?.()?.isDirectory);
    } catch {
      /* 取不到目录信息时按普通文件处理 */
    }
    if (directory) {
      folders += 1;
      continue;
    }
    const file = item.getAsFile();
    if (file) files.push(file);
  }
  return { files, folders };
}

export function Uploader({
  resolveTarget,
  onFinished,
  onRunningChange,
  onEmpty,
  startLabel = "开始上传",
  disabledReason,
  compact = false,
}: {
  resolveTarget: () => Promise<UploadTarget | null>;
  onFinished?: (summary: UploadSummary) => void;
  onRunningChange?: (running: boolean) => void;
  onEmpty?: () => void;
  startLabel?: string;
  disabledReason?: string;
  compact?: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<Item[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => itemsRef.current.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
  }, []);

  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  // 文件拖到虚线框外时，浏览器默认会直接打开它，正在排队的列表就丢了
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    const prevent = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const reset = () => setDragging(false);
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    window.addEventListener("drop", reset);
    window.addEventListener("dragend", reset);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
      window.removeEventListener("drop", reset);
      window.removeEventListener("dragend", reset);
    };
  }, []);

  const patch = useCallback((key: string, update: Partial<Item>) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...update } : item)));
  }, []);

  const addFiles = (list: FileList | File[] | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    if (incoming.length === 0) return;
    const next: Item[] = incoming.map((file) => {
      const error = fileSizeError(file.size);
      return {
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        status: error ? "invalid" : "queued",
        progress: 0,
        error,
        previewUrl: !error && file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      };
    });
    setItems((current) => [...current, ...next]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const hasFiles = (event: ReactDragEvent<HTMLDivElement>) =>
    event.dataTransfer?.types.includes("Files") ?? false;

  const handleDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (running || !hasFiles(event)) return;
    event.preventDefault();
    setDragging(true);
  };

  const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (running || !hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDragging(true);
  };

  const handleDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const stillInside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!stillInside) setDragging(false);
  };

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragging(false);
    if (running) return;
    const { files, folders } = filesFromDrop(event.dataTransfer);
    if (folders > 0) {
      toast.error("暂时不能直接拖文件夹，请打开文件夹后选择里面的文件");
    }
    addFiles(files);
  };

  const remove = (key: string) => {
    const found = items.find((item) => item.key === key);
    if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
    const remaining = items.filter((item) => item.key !== key);
    setItems(remaining);
    if (remaining.length === 0) onEmpty?.();
    const summary = summarizeUploads(remaining.map((item) => item.status));
    if (summary.complete) onFinished?.(summary);
  };

  const uploadItem = async (item: Item, target: UploadTarget): Promise<UploadStatus> => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      patch(item.key, { status: "uploading", progress: 0, error: undefined });
      try {
        const result = await uploadOnce(item.file, target, (fraction) =>
          patch(item.key, { progress: fraction }),
        );
        patch(item.key, { status: result.duplicate ? "duplicate" : "done", progress: 1 });
        return result.duplicate ? "duplicate" : "done";
      } catch (error) {
        const message = error instanceof Error ? error.message : "上传失败";
        if (error instanceof RetryableError && attempt < MAX_ATTEMPTS) {
          patch(item.key, { error: `${message}，${attempt * 2} 秒后自动重试…` });
          await sleep(attempt * 2000);
          continue;
        }
        const status = error instanceof RetryableError ? "retryable" : "invalid";
        patch(item.key, { status, error: message });
        return status;
      }
    }
    return "retryable";
  };

  const start = async (onlyFailed = false) => {
    const queue = items.filter((item) => item.status === (onlyFailed ? "retryable" : "queued"));
    if (running || disabledReason || queue.length === 0) return;
    setRunning(true);
    onRunningChange?.(true);
    try {
      const target = await resolveTarget();
      if (!target) return;
      const outcomes = new Map(items.map((item) => [item.key, item.status]));
      const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          outcomes.set(next.key, await uploadItem(next, target));
        }
      });
      await Promise.all(workers);
      onFinished?.(summarizeUploads(outcomes.values()));
    } catch {
      toast.error("暂时无法开始上传，文件已保留，请检查网络后重试");
    } finally {
      onRunningChange?.(false);
      setRunning(false);
    }
  };

  const { queued, retryable, invalid, done, duplicate, complete } = summarizeUploads(items.map((item) => item.status));

  return (
    <div
      className="space-y-4"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="peer sr-only"
        id="uploader-input"
        onChange={(event) => addFiles(event.target.files)}
        disabled={running}
      />
      <label
        htmlFor="uploader-input"
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-rule-strong bg-surface px-4 text-center transition-colors duration-150 hover:border-brand hover:bg-brand-tint/40 peer-focus-visible:ring-2 peer-focus-visible:ring-brand",
          compact ? "py-6" : "py-10",
          dragging && "border-solid border-brand bg-brand-tint/60",
          running && "pointer-events-none opacity-60",
        )}
      >
        <ImagePlus className="size-7 text-brand" aria-hidden />
        <span className="font-medium text-ink">
          {dragging ? "松手即可加入上传列表" : "选择照片或文件"}
        </span>
        <span className="text-sm text-ink-3">
          {dragging
            ? "可以一次拖入多个文件"
            : `支持拖放或手机拍照，单个文件不超过 ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`}
        </span>
      </label>

      {items.length > 0 ? (
        <ul className="divide-y divide-rule rounded-lg border border-rule bg-surface">
          {items.map((item) => (
            <li key={item.key} className="flex items-center gap-3 px-3 py-2.5">
              <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-paper">
                {item.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.previewUrl} alt="" className="size-full object-cover" />
                ) : (
                  <FileText className="size-5 text-ink-3" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base text-ink" title={item.file.name}>{item.file.name}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="tabular text-ink-3">{formatBytes(item.file.size)}</span>
                  <StatusText item={item} />
                </div>
                {item.status === "uploading" ? (
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-paper">
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-200 ease-out"
                      style={{ width: `${Math.round(item.progress * 100)}%` }}
                    />
                  </div>
                ) : null}
              </div>
              {!running && (item.status === "queued" || item.status === "retryable" || item.status === "invalid") ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(item.key)}
                  aria-label={`移除 ${item.file.name}`}
                >
                  <X />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {items.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          {queued > 0 || running ? (
            <Button type="button" onClick={() => start(false)} disabled={running || Boolean(disabledReason)}>
              {running ? <Loader2 className="animate-spin" /> : null}
              {running ? "正在上传…" : `${startLabel}（${queued} 个）`}
            </Button>
          ) : null}
          {retryable > 0 && !running ? (
            <Button type="button" variant="outline" onClick={() => start(true)} disabled={Boolean(disabledReason)}>
              <RotateCw />
              重试失败的 {retryable} 个
            </Button>
          ) : null}
          {disabledReason && queued + retryable > 0 ? <p className="text-sm text-warning">{disabledReason}</p> : null}
          <div role="status" className="w-full space-y-1 text-sm">
            {running ? <p className="text-ink-2">正在上传，请保持页面打开</p> : <>
              {done + duplicate > 0 && (
                <p className={cn("flex items-center gap-1.5", complete ? "text-success" : "text-ink-2")}>
                  {complete && <CheckCircle2 className="size-4" aria-hidden />}
                  已上传 {done} 个{duplicate ? `，已跳过 ${duplicate} 个重复文件` : ""}
                </p>
              )}
              {retryable > 0 && <p className="text-warning">{retryable} 个文件上传失败，可以重试。</p>}
              {invalid > 0 && <p className="text-warning">{invalid} 个文件无法上传，请移除后重新选择。</p>}
            </>}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StatusText({ item }: { item: Item }) {
  switch (item.status) {
    case "queued":
      return <span className="text-ink-3">等待上传</span>;
    case "uploading":
      return (
        <span className="text-brand">
          {item.error ?? `${Math.round(item.progress * 100)}%`}
        </span>
      );
    case "done":
      return <span className="text-success">已上传</span>;
    case "duplicate":
      return <span className="text-ink-3">已存在，跳过</span>;
    case "invalid":
    case "retryable":
      return (
        <span className="flex items-center gap-1 text-danger">
          <AlertCircle className="size-3.5" aria-hidden />
          {item.error}
        </span>
      );
    default: {
      const unreachable: never = item.status;
      return unreachable;
    }
  }
}
