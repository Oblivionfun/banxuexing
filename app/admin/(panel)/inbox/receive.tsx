"use client";

import { useActionState } from "react";
import { enqueue } from "@/app/admin/inbox-actions";
import { SubmitButton } from "@/components/admin/buttons";

export function Receive() {
  const [message, action] = useActionState(enqueue, "");
  return <form action={action} className="space-y-4 rounded-lg border border-rule bg-surface p-5">
    <label className="block font-medium">来源<select className="field mt-2" name="kind">
      <option value="wechat">企微群消息</option><option value="meeting">腾讯会议转写</option>
    </select></label>
    <label className="block font-medium">材料原文<textarea name="body" className="field mt-2" rows={7}
      placeholder="粘贴一条群消息或一段会议转写，保留日期和时间戳，便于回查。" required maxLength={8000} /></label>
    <SubmitButton>加入待确认箱</SubmitButton>
    <p role="status" className="text-brand">{message}</p>
  </form>;
}
