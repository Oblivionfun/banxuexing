"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Segmented, SubjectPicker } from "@/components/admin/choice";
import { Field } from "@/components/admin/field";
import { Uploader } from "@/components/admin/uploader";
import { Button } from "@/components/ui/button";
import { MATERIAL_CATEGORIES, type MaterialCategory } from "@/lib/enums";
import { materialCategoryLabel } from "@/lib/labels";
import { formatMonthDay, todayKey } from "@/lib/time";
import type { UploadSummary } from "@/lib/upload-queue";
import { createMaterialSetAction } from "../../actions";
import { NotifyButton } from "../notify-button";

type SubjectOption = { id: number; name: string; hue: number };
type SetOption = {
  id: number;
  title: string;
  subjectId: number;
  category: MaterialCategory;
  fileCount: number;
};

export function UploadForm({
  subjects,
  sets,
  initialSubjectId,
  initialSetId,
}: {
  subjects: SubjectOption[];
  sets: SetOption[];
  initialSubjectId?: number;
  initialSetId?: number;
}) {
  const router = useRouter();
  const [subjectId, setSubjectId] = useState<number | undefined>(initialSubjectId);
  const [mode, setMode] = useState<"new" | "existing">(initialSetId ? "existing" : "new");
  const [existingSetId, setExistingSetId] = useState<number | undefined>(initialSetId);
  const [category, setCategory] = useState<MaterialCategory>("textbook");
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [targetSetId, setTargetSetId] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<UploadSummary | null>(null);
  const [running, setRunning] = useState(false);

  const subject = subjects.find((item) => item.id === subjectId);
  const subjectSets = useMemo(
    () => sets.filter((set) => set.subjectId === subjectId),
    [sets, subjectId],
  );
  const autoTitle = subject
    ? `${subject.name}${materialCategoryLabel(category)} ${formatMonthDay(todayKey())}`
    : "";
  const effectiveTitle = titleTouched ? title : autoTitle;

  const pickSubject = (id: number) => {
    setSubjectId(id);
    setExistingSetId(undefined);
    setErrors({});
  };

  const resolveTarget = async () => {
    if (targetSetId) return { setId: targetSetId };
    if (!subjectId) {
      setErrors({ subjectId: "请先选择科目" });
      toast.error("请先选择科目");
      return null;
    }
    if (mode === "existing") {
      if (!existingSetId) {
        setErrors({ setId: "请选择要追加到的资料册" });
        toast.error("请选择要追加到的资料册");
        return null;
      }
      setTargetSetId(existingSetId);
      return { setId: existingSetId };
    }
    const result = await createMaterialSetAction({
      subjectId,
      category,
      title: effectiveTitle,
      note,
    });
    if (!result.id) {
      setErrors(result.fieldErrors ?? {});
      toast.error(result.error ?? "资料册没有建好，请重试");
      return null;
    }
    setErrors({});
    setTargetSetId(result.id);
    return { setId: result.id };
  };

  const onFinished = (summary: UploadSummary) => {
    if (summary.failed > 0) {
      toast.error(`还有 ${summary.failed} 个文件未上传，请检查列表`);
    } else if (summary.complete) {
      setReceipt(summary);
    }
    router.refresh();
  };

  const startNew = (sameSet: boolean) => {
    setExistingSetId(sameSet && targetSetId ? targetSetId : undefined);
    setTargetSetId(null);
    setReceipt(null);
    setTitle("");
    setTitleTouched(false);
    setNote("");
    setErrors({});
    setMode(sameSet ? "existing" : "new");
  };

  const targetTitle = mode === "existing"
    ? subjectSets.find((set) => set.id === existingSetId)?.title
    : effectiveTitle;
  const disabledReason = !subject
    ? "请先选择科目"
    : mode === "existing" && !targetTitle ? "请选择要追加到的资料册" : undefined;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10">
      {targetSetId ? (
        <section className="min-w-0 border-l-2 border-brand pl-4">
          <p className="text-sm text-ink-2">{subject?.name} · {mode === "new" ? "新建资料册" : "追加到资料册"}</p>
          <h2 className="mt-1 wrap-anywhere text-lg font-semibold text-ink">{targetTitle}</h2>
          {!receipt && <p className="mt-2 text-sm text-ink-2">新选和重试的文件都会传到这个资料册。</p>}
        </section>
      ) : (
      <fieldset disabled={running} className="min-w-0 space-y-6">
        <Field label="科目" error={errors.subjectId}>
          <SubjectPicker
            subjects={subjects}
            value={subjectId}
            onChange={pickSubject}
            className="lg:grid-cols-3 xl:grid-cols-5"
          />
        </Field>

        {subject ? (
          <>
            <Segmented
              label="上传方式"
              value={mode}
              onChange={setMode}
              options={[
                { value: "new", label: "新建资料册" },
                { value: "existing", label: "追加到已有资料册", disabled: subjectSets.length === 0 },
              ]}
            />

            {mode === "new" ? (
              <div className="space-y-5">
                <Field label="类别">
                  <div role="radiogroup" aria-label="类别" className="flex flex-wrap gap-2">
                    {MATERIAL_CATEGORIES.map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={category === value}
                        onClick={() => setCategory(value)}
                        className={cn(
                          "h-11 rounded-lg border px-4 text-base transition-colors duration-150",
                          category === value
                            ? "border-brand bg-brand-tint font-medium text-brand"
                            : "border-rule-strong bg-surface text-ink hover:border-ink-3",
                        )}
                      >
                        {materialCategoryLabel(value)}
                      </button>
                    ))}
                  </div>
                </Field>
                <Field
                  label="标题"
                  htmlFor="set-title"
                  hint="老师和家长会看到这个标题，例如：七年级上册课本 第三章"
                  error={errors.title}
                >
                  <input
                    id="set-title"
                    className="field"
                    value={effectiveTitle}
                    onChange={(event) => {
                      setTitleTouched(true);
                      setTitle(event.target.value);
                    }}
                    maxLength={80}
                  />
                </Field>
                <Field label="备注（可选）" htmlFor="set-note" error={errors.note}>
                  <textarea
                    id="set-note"
                    className="field min-h-20"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="例如：老师要求周五前看完"
                    maxLength={1000}
                  />
                </Field>
              </div>
            ) : (
              <Field label="资料册" htmlFor="existing-set" error={errors.setId}>
                <select
                  id="existing-set"
                  className="field"
                  value={existingSetId ?? ""}
                  onChange={(event) => setExistingSetId(Number(event.target.value) || undefined)}
                >
                  <option value="">请选择</option>
                  {subjectSets.map((set) => (
                    <option key={set.id} value={set.id}>
                      {materialCategoryLabel(set.category)}：{set.title}（{set.fileCount} 个文件）
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </>
        ) : (
          <p className="text-ink-3">先选科目，再选择照片。</p>
        )}
      </fieldset>
      )}

      <div className="min-w-0">
        {receipt && targetSetId ? (
          <div role="status" className="rounded-lg border border-rule bg-surface p-5">
            <p className="flex items-center gap-2 font-semibold text-success">
              <CheckCircle2 className="size-5" />
              上传完成
            </p>
            <p className="mt-2 text-ink-2">
              已上传 {receipt.done} 个文件{receipt.duplicate ? `，跳过 ${receipt.duplicate} 个重复文件` : ""}。老师和家长现在可在档案中查看。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={`/materials/${targetSetId}`}>看看家长端效果</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/materials/${targetSetId}`}>调整顺序或删除</Link>
              </Button>
              <NotifyButton kind="set" id={targetSetId} />
              <Button type="button" variant="outline" size="sm" onClick={() => startNew(true)}>
                继续追加
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => startNew(false)}>
                再建一份
              </Button>
            </div>
          </div>
        ) : (
          <Uploader
            resolveTarget={resolveTarget}
            onFinished={onFinished}
            onRunningChange={setRunning}
            onEmpty={targetSetId ? () => startNew(true) : undefined}
            disabledReason={targetSetId ? undefined : disabledReason}
          />
        )}
      </div>
    </div>
  );
}
