import { expect, it } from "vitest";
import { MAX_UPLOAD_BYTES } from "@/lib/file-types";
import { fileSizeError, summarizeUploads } from "@/lib/upload-queue";

it("空文件和超限文件必须更换，恰好达到上限仍可上传", () => {
  expect(fileSizeError(0)).toContain("空文件");
  expect(fileSizeError(MAX_UPLOAD_BYTES + 1)).toContain("上限");
  expect(fileSizeError(MAX_UPLOAD_BYTES)).toBeUndefined();
  expect(fileSizeError(1)).toBeUndefined();
});

it("重试时保留已完成和跳过的文件，仍有失败、排队或上传中的项不得宣告完成", () => {
  expect(summarizeUploads(["invalid", "retryable", "done", "duplicate"])).toMatchObject({
    failed: 2, retryable: 1, invalid: 1, done: 1, duplicate: 1, complete: false,
  });
  for (const status of ["invalid", "retryable", "queued", "uploading"] as const) {
    expect(summarizeUploads(["done", status])).toMatchObject({ complete: false });
  }
  expect(summarizeUploads(["duplicate", "done", "done"])).toMatchObject({
    done: 2, duplicate: 1, failed: 0, complete: true,
  });
  expect(summarizeUploads(["duplicate"]).complete).toBe(true);
  expect(summarizeUploads([]).complete).toBe(false);
});
