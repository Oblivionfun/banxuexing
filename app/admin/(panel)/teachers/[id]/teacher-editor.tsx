"use client";

import { useState, useTransition } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { updateTeacherAction } from "@/app/admin/teacher-actions";
import { Field } from "@/components/admin/field";
import { Segmented } from "@/components/admin/choice";
import { TeacherHeading } from "@/components/teacher-directory";
import { SubjectSwatch } from "@/components/subject-mark";
import { TeacherProfileView } from "@/components/site/teacher-profile";
import { Button } from "@/components/ui/button";
import { sharedProfile, teacherKinds, type TeacherDraft, type TeacherSubject } from "@/lib/teacher-directory";

type Props = {
  id: string;
  revision: number;
  initial: TeacherDraft;
  hasPublished: boolean;
  needsSave: boolean;
  changed: boolean;
  subjects: TeacherSubject[];
};

const template = `📚 授课方向
▪ 适合年级：
▪ 擅长主题：
🏆 教育与教学经历
▪ 教育背景：
▪ 教学经历：
💡 教学方法
▪ 授课风格：
▪ 课堂示例：`;

export function TeacherEditor({ id, revision, initial, hasPublished, needsSave, changed, subjects }: Props) {
  const [draft, setDraft] = useState(initial);
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [loading, setLoading] = useState(false);
  const busy = pending || loading;
  const dirty = needsSave || draft.name !== initial.name || draft.raw !== initial.raw || draft.kind !== initial.kind
    || draft.subjects.join() !== initial.subjects.join();
  const { profile, hidden } = sharedProfile(draft.raw);
  const canPublish = !dirty && (!hasPublished || changed) && profile.sections.length > 0;

  function edit(fields: Partial<TeacherDraft>) {
    setDraft(prev => ({ ...prev, ...fields }));
    setConfirmed(false);
    setErrors({});
  }

  async function importText(file: File) {
    setLoading(true);
    try {
      if (!/\.(txt|md)$/i.test(file.name) || file.size > 50000) {
        return setErrors({ raw: "请选择 50 KB 以内的 TXT 或 Markdown 纯文本文件。" });
      }
      const raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()).trim();
      if (!raw || raw.includes("\0") || raw.length > 10000) {
        return setErrors({ raw: "请检查文本内容，最多 10000 字。" });
      }
      edit({ raw });
    } catch {
      setErrors({ raw: "无法读取，请使用 UTF-8 文本，或直接粘贴简历。" });
    } finally {
      setLoading(false);
    }
  }

  function submit(action: "save" | "publish" | "withdraw") {
    const details = action === "save" ? draft : action === "publish" ? { confirm: confirmed } : {};
    start(async () => {
      const result = await updateTeacherAction({ id, revision, action, ...details });
      setErrors(result);
      if (!Object.keys(result).length) toast.success({ save: "草稿已保存", publish: "已发布到学习档案", withdraw: "已从学习档案撤回" }[action]);
    });
  }

  return <div className="grid items-start gap-7 lg:grid-cols-2">
    <form className="min-w-0" onSubmit={event => {
      event.preventDefault();
      if (dirty && !busy) submit("save");
    }}>
      <fieldset className="min-w-0 space-y-5" disabled={busy}>
        <Field htmlFor="teacher-name" label="展示称呼" error={errors.name} hint="仅填获准展示的称呼，如姓氏加“老师”。">
          <input className="field" id="teacher-name" required maxLength={24} value={draft.name}
            onChange={event => edit({ name: event.target.value })} />
        </Field>
        <Segmented label="老师类型" options={teacherKinds} value={draft.kind} onChange={kind => edit({ kind })} />
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-ink-2">关联科目，可多选</legend>
          <div className="flex flex-wrap gap-x-4">
            {subjects.map(subject => <label key={subject.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2">
              <input type="checkbox" className="size-4 accent-brand" checked={draft.subjects.includes(subject.id)}
                onChange={event => edit({ subjects: event.target.checked
                  ? [...draft.subjects, subject.id] : draft.subjects.filter(item => item !== subject.id) })} />
              <SubjectSwatch hue={subject.hue} />
              {subject.name}
            </label>)}
          </div>
          {errors.subjects && <p role="alert" className="text-sm text-danger">{errors.subjects}</p>}
        </fieldset>
        <div>
          {!draft.raw.trim() && <div className="mb-3 flex flex-wrap gap-2">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-rule-strong bg-surface px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-brand">
              <FileText className="size-4" aria-hidden />导入文本文件
              <input type="file" accept=".txt,.md" className="sr-only" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void importText(file);
              }} />
            </label>
            <Button type="button" variant="outline" size="sm" onClick={() => edit({ raw: template })}>填入简历模板</Button>
          </div>}
          <Field htmlFor="teacher-raw" label="简历原文" error={errors.raw}
            hint="支持粘贴或导入 TXT、MD 文件。请先去掉联系方式、住址及学生姓名，最多 10000 字。">
            <textarea id="teacher-raw" className="field min-h-64 leading-7" maxLength={10000} required value={draft.raw}
              placeholder="粘贴教学背景、辅导经历和擅长的教学方法…" onChange={event => edit({ raw: event.target.value })} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!dirty}>保存草稿</Button>
          <span className="text-sm text-ink-2">{dirty ? "修改尚未保存" : "草稿已保存"}</span>
        </div>
      </fieldset>
    </form>
    <section className="min-w-0 rounded-lg border border-rule bg-surface p-4 sm:p-6">
      <div className="mb-5 border-b border-rule pb-4">
        <h2 className="font-semibold">档案展示预览</h2>
        {hidden && <p className="mt-2 text-sm text-ink-2">已隐藏原件标题或疑似个人信息的条目，请核对剩余内容。</p>}
      </div>
      <TeacherHeading name={draft.name || "老师称呼"} kind={draft.kind} subjects={subjects.filter(item => draft.subjects.includes(item.id))} />
      <div className="wrap-anywhere">
        {profile.sections.length ? <TeacherProfileView profile={profile} />
          : <p className="my-6 text-ink-3">填写可展示的简历正文后，这里会自动排版。</p>}
      </div>
      <div className="mt-6 space-y-3 border-t border-rule pt-4">
        {canPublish && <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand" disabled={busy}
            checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          <span>已获老师授权并核对预览，允许持查看链接的家长和老师阅读。</span>
        </label>}
        {dirty && <p className="text-sm text-ink-2">{hasPublished ? "新内容保存后还需发布，档案暂时保留上一个版本。" : "保存草稿后可核对并发布。"}</p>}
        <div className="flex flex-wrap gap-2">
          {canPublish && <Button disabled={!confirmed || busy} onClick={() => submit("publish")}>
            {hasPublished ? "发布新版" : "发布到学习档案"}
          </Button>}
          {hasPublished && <Button variant="outline" disabled={busy || (dirty && !needsSave)} onClick={() => submit("withdraw")}>撤回简历</Button>}
        </div>
        {errors.form && <p role="alert" className="text-danger">{errors.form}</p>}
      </div>
    </section>
  </div>;
}
