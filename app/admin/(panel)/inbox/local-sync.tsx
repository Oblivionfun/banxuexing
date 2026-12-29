"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { bindLocalGroup } from "@/app/admin/local-sync-actions";
import { Button } from "@/components/ui/button";
import type { LocalTarget } from "@/lib/group-ocr";
import { GroupDemo } from "./group-demo";
import { LocalHistory } from "./local-history";

export function LocalSync({ target, directAvailable }: { target: LocalTarget | null; directAvailable: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (target) return <div className="space-y-4">
    <GroupDemo {...target} mode="local" directAvailable={directAvailable} />
    <LocalHistory {...target} />
  </div>;

  return <form className="space-y-4 rounded-lg border border-rule bg-surface p-5" autoComplete="off"
    onSubmit={async e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      setBusy(true);
      try { setError(await bindLocalGroup(data)); }
      catch { setError("请检查本机服务，刷新后重试。"); }
      finally { setBusy(false); }
    }}>
    <h2 className="flex items-center gap-2 text-lg font-semibold"><LockKeyhole className="size-5 text-brand" aria-hidden />绑定一个客户群</h2>
    <p className="text-sm text-ink-2">每个本机资料库只绑定一次。请核对群名和成员，不能区分同名群或同名成员。</p>
    <label className="block font-medium">完整群名
      <input className="field mt-2" name="group" placeholder="不含括号中的群人数" maxLength={100} required />
    </label>
    <label className="block font-medium">群内显示的完整昵称
      <input className="field mt-2" name="teacher" placeholder="只接收这位成员的文字" maxLength={100} required />
    </label>
    <label className="block font-medium">接收范围
      <select name="scope" className="field mt-2">
        <option value="teaching">仅教学文字（作业、课堂反馈等）</option>
        <option value="sender">这位成员的全部可识别文字</option>
      </select>
    </label>
    <label className="block font-medium">企微窗口显示的时间
      <select className="field mt-2" name="clock">
        <option value="mac">跟随这台 Mac 的时区</option>
        <option value="beijing">北京时间</option>
      </select>
    </label>
    <label className="flex min-h-11 cursor-pointer items-start gap-2">
      <input type="checkbox" required name="consent" className="mt-1 size-4 shrink-0 accent-brand" />
      <span className="text-sm">我已获授权在本机接收该群中指定成员的文字，确认以上范围准确。绑定后后台会尝试自动读取。</span>
    </label>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <Button disabled={busy} className="w-full">{busy ? "正在绑定…" : "确认绑定到本机"}</Button>
  </form>;
}

export function RefreshArchive() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 30000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
