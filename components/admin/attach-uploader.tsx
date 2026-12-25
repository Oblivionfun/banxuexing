"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Uploader, type UploadTarget } from "@/components/admin/uploader";

export function AttachUploader({ target, startLabel }: { target: UploadTarget; startLabel?: string }) {
  const router = useRouter();
  return (
    <Uploader
      compact
      startLabel={startLabel}
      resolveTarget={async () => target}
      onFinished={(summary) => {
        if (summary.failed) toast.error(`还有 ${summary.failed} 个文件未上传，请检查列表`);
        else if (summary.complete) toast.success(`已上传 ${summary.done} 个文件${summary.duplicate ? `，跳过 ${summary.duplicate} 个重复文件` : ""}`);
        router.refresh();
      }}
    />
  );
}
