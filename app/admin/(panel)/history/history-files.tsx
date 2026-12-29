"use client";

import { Paperclip, X } from "lucide-react";
import { RetryableError, uploadOnce } from "@/components/admin/uploader";
import { Button } from "@/components/ui/button";
import { ACCEPT_ATTRIBUTE } from "@/lib/file-types";
import { formatBytes } from "@/lib/labels";
import { fileSizeError, type UploadStatus } from "@/lib/upload-queue";

export type Attachment = {
  file: File;
  status: UploadStatus;
  issue?: string;
  progress?: number;
};

export function AttachmentList({ files, change, id }: {
  files: Attachment[];
  change?: (next: Attachment[]) => void;
  id: string;
}) {
  return (
    <div className="min-w-0">
      {change && <>
        <input id={id} type="file" multiple className="peer sr-only" accept={ACCEPT_ATTRIBUTE}
          onChange={event => {
            const added = Array.from(event.target.files ?? []).map((file): Attachment => {
              const issue = fileSizeError(file.size);
              return { file, issue, status: issue ? "invalid" : "queued" };
            });
            change([...files, ...added]);
            event.target.value = "";
          }} />
        <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-rule-strong px-3 text-brand hover:bg-brand-tint peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
          <Paperclip className="size-4" aria-hidden />
          添加本节照片或文件
        </label>
      </>}
      {files.length > 0 && (
        <ul className="mt-2 divide-y divide-rule">
          {files.map(({ file, status, issue, progress }, index) => (
            <li key={index} className="flex min-h-11 items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 wrap-anywhere">{file.name}</span>
              <span className="text-ink-3">{formatBytes(file.size)}</span>
              {status === "uploading" && <span className="tabular text-brand">{progress ?? 0}%</span>}
              {status === "duplicate" && <span className="text-ink-2">已跳过重复</span>}
              {status === "done" && <span className="text-success">已上传</span>}
              {issue && <span className="max-w-36 wrap-anywhere text-danger">{issue}</span>}
              {change && (
                <Button variant="ghost" size="icon" aria-label={"移除 " + file.name} type="button"
                  onClick={() => change(files.filter((_, i) => i !== index))}><X /></Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 同册按选择顺序上传，避免同一文件并发查重。不同课次最多同时传三册。 */
export async function uploadHistoryFiles(
  items: { id: number; files: Attachment[] }[],
  update: (row: number, index: number, data: Attachment) => void,
) {
  const batches = new Map<number, { file: File; row: number; index: number }[]>();
  items.forEach(({ id, files }, row) => {
    const batch = batches.get(id) ?? [];
    files.forEach(({ file, status }, index) => {
      if (status === "queued" || status === "retryable") batch.push({ file, row, index });
    });
    if (batch.length) batches.set(id, batch);
  });
  const queue = [...batches];
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    for (let batch = queue.shift(); batch; batch = queue.shift()) {
      const [setId, files] = batch;
      for (const { file, row, index } of files) {
        const progress = (fraction: number) =>
          update(row, index, { file, status: "uploading", progress: Math.round(fraction * 100) });
        progress(0);
        try {
          const result = await uploadOnce(file, { setId }, progress);
          update(row, index, { file, status: result.duplicate ? "duplicate" : "done" });
        } catch (e) {
          update(row, index, { file, status: e instanceof RetryableError ? "retryable" : "invalid",
            issue: e instanceof Error ? e.message : "上传失败" });
        }
      }
    }
  }));
}
