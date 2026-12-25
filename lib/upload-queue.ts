import { MAX_UPLOAD_BYTES } from "@/lib/file-types";

export type UploadStatus = "queued" | "uploading" | "done" | "duplicate" | "retryable" | "invalid";

export function fileSizeError(bytes: number) {
  if (bytes === 0) return "空文件不能上传";
  if (bytes > MAX_UPLOAD_BYTES) return `超过 ${MAX_UPLOAD_BYTES / 1024 / 1024} MB 上限`;
}

/** 按整个队列结算。重试只替换原文件的状态，不能漏掉未参与本轮上传的文件。 */
export function summarizeUploads(statuses: Iterable<UploadStatus>) {
  const count = { queued: 0, uploading: 0, done: 0, duplicate: 0, retryable: 0, invalid: 0 };
  for (const status of statuses) count[status] += 1;
  const failed = count.invalid + count.retryable;
  return {
    ...count,
    failed,
    complete: count.done + count.duplicate > 0 && count.queued + count.uploading + failed === 0,
  };
}

export type UploadSummary = ReturnType<typeof summarizeUploads>;
