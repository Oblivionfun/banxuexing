"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { ActionButton, SubmitButton } from "@/components/admin/buttons";
import { Field } from "@/components/admin/field";
import { saveStudentAction, type FormState } from "../../actions";
import { saveWebhookAction, testWebhookAction } from "../../notify-actions";
import { saveCompanionReportAction } from "../../report-actions";

function useToastOnSave(state: FormState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);
}

export function StudentForm({ initial }: { initial: { name: string; grade: string; intro: string } }) {
  const [state, action] = useActionState<FormState, FormData>(saveStudentAction, {});
  useToastOnSave(state);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <Field label="学生称呼" htmlFor="name" hint="页面顶部显示，例如：小星" error={errors.name}>
          <input id="name" name="name" defaultValue={initial.name} maxLength={20} required className="field" />
        </Field>
        <Field label="年级（可选）" htmlFor="grade" error={errors.grade}>
          <input id="grade" name="grade" defaultValue={initial.grade} maxLength={20} placeholder="例如：初二" className="field" />
        </Field>
      </div>
      <Field label="简介（可选）" htmlFor="intro" hint="显示在家长端首页，例如本学期的目标" error={errors.intro}>
        <textarea id="intro" name="intro" defaultValue={initial.intro} maxLength={500} className="field min-h-20" />
      </Field>
      <SubmitButton>保存</SubmitButton>
    </form>
  );
}

export function WebhookForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveWebhookAction, {});
  const [address, setAddress] = useState(initial);
  useToastOnSave(state);
  return (
    <form action={action} className="space-y-4">
      <Field
        label="群机器人地址"
        htmlFor="webhook"
        hint="在企业微信群右上角 → 群机器人 → 添加机器人，复制 Webhook 地址。留空保存可以取消。"
        error={state.fieldErrors?.webhook}
      >
        <input
          id="webhook"
          name="webhook"
          type="url"
          inputMode="url"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=…"
          className="field font-[ui-monospace,monospace] text-sm"
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <SubmitButton size="sm">保存</SubmitButton>
        {initial && (pending || address.trim() !== initial) ? (
          <p className="self-center text-sm text-ink-2">请先保存地址，再测试发送。</p>
        ) : initial ? (
          <ActionButton action={() => testWebhookAction({ confirm: true, expected: initial })} variant="outline"
            confirm={{
              title: "向企业微信群发送测试消息？",
              description: "已保存的群机器人将发送一条连接测试消息，群成员可通过消息中的链接查看学习档案。",
              confirmText: "确认发送",
            }}>
            发一条测试消息
          </ActionButton>
        ) : null}
      </div>
    </form>
  );
}

export function CompanionReportForm({ profile, plan }: { profile: string; plan: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveCompanionReportAction, {});
  useToastOnSave(state);
  return (
    <form action={action} className="mt-4 space-y-4">
      <Field label="学情" htmlFor="report-profile" hint="可填写成绩、目标和当前薄弱点。" error={state.fieldErrors?.profile}>
        <textarea id="report-profile" name="profile" defaultValue={profile} maxLength={6000} className="field min-h-24" />
      </Field>
      <Field label="全年规划" htmlFor="report-plan" hint="可填写各阶段的时间、课时和目标。" error={state.fieldErrors?.plan}>
        <textarea id="report-plan" name="annualPlan" defaultValue={plan} maxLength={6000} className="field min-h-24" />
      </Field>
      <SubmitButton>保存陪伴方案设置</SubmitButton>
    </form>
  );
}
