"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { SubmitButton } from "@/components/admin/buttons";
import { Field } from "@/components/admin/field";
import { MATERIAL_CATEGORIES, type MaterialCategory } from "@/lib/enums";
import { materialCategoryLabel } from "@/lib/labels";
import { updateMaterialSetAction, type FormState } from "../../../actions";
import { NotifyButton } from "../../notify-button";

export function SetForm({
  setId,
  hasFiles,
  notifiedAt,
  subjects,
  initial,
}: {
  setId: number;
  hasFiles: boolean;
  notifiedAt: Date | null;
  subjects: { id: number; name: string }[];
  initial: { subjectId: number; category: MaterialCategory; title: string; note: string };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    updateMaterialSetAction.bind(null, setId),
    {},
  );
  const errors = state.fieldErrors ?? {};
  const [values, setValues] = useState(initial);
  const dirty = values.title.trim() !== initial.title || values.note.trim() !== initial.note ||
    values.subjectId !== initial.subjectId || values.category !== initial.category;
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <form action={action} className="space-y-5">
      <Field label="标题" htmlFor="title" error={errors.title}>
        <input id="title" name="title" value={values.title} maxLength={80} required className="field"
          onChange={(event) => setValues({ ...values, title: event.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="科目" htmlFor="subjectId" error={errors.subjectId}>
          <select id="subjectId" name="subjectId" value={values.subjectId} className="field"
            onChange={(event) => setValues({ ...values, subjectId: Number(event.target.value) })}>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="类别" htmlFor="category" error={errors.category}>
          <select id="category" name="category" value={values.category} className="field"
            onChange={(event) => setValues({ ...values, category: event.target.value as MaterialCategory })}>
            {MATERIAL_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {materialCategoryLabel(value)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="备注" htmlFor="note" error={errors.note}>
        <textarea id="note" name="note" value={values.note} maxLength={1000} className="field min-h-24"
          onChange={(event) => setValues({ ...values, note: event.target.value })} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton>保存</SubmitButton>
        {hasFiles && <NotifyButton
          kind="set"
          id={setId}
          notifiedAt={notifiedAt}
          disabledReason={pending || dirty ? "请先保存资料册，再推送到群" : undefined}
        />}
        {state.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
      </div>
    </form>
  );
}
