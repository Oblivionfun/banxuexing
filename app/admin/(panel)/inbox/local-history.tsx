"use client";

import { ChevronDown, FileText, History } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { importLocalHistory } from "@/app/admin/local-sync-actions";
import { Field } from "@/components/admin/field";
import { Button } from "@/components/ui/button";
import { filterTranscript } from "@/lib/local-transcript";

type Props = { group: string; teacher: string; scope: "teaching" | "sender" };
const maxBytes = 256 * 1024;
const maxMessages = 300;
const sizeError = "一次最多 256 KiB，请按完整消息分批补录。";
const time = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function LocalHistory(props: Props) {
  // 切换群、人员或筛选范围时同时清空原文和预览信息。
  return <TranscriptForm key={JSON.stringify([props.group, props.teacher, props.scope])} {...props} />;
}

function TranscriptForm({ group, teacher, scope }: Props) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");

  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const preview = useMemo(() => filterTranscript(text, teacher, scope), [text, teacher, scope]);
  const count = preview.messages.length;
  const canSave = !busy && !error && count > 0 && count <= maxMessages;

  function change(value: string) {

    setReceipt("");
    if (value.length > maxBytes || new TextEncoder().encode(value).length > maxBytes) return setError(sizeError);
    if (value.includes("\0")) return setError("内容包含非文本字符，请检查文件编码。");
    setError("");
    setText(value);
  }

  async function read(file: File) {

    setReceipt("");
    if (!/\.txt$/i.test(file.name)) return setError("请打开 UTF-8 编码的 .txt 文件。");
    if (!file.size) return setError("文件是空的，请重新选择。");
    if (file.size > maxBytes) return setError(sizeError);
    setBusy("reading");
    try {
      change(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
    } catch {
      setError("读取失败，请检查文件是否可用并以 UTF-8 编码保存。");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!canSave) return;
    if (!["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname)) {

      setReceipt("请从这台 Mac 的本机入口打开自动归档。原文未提交。");
      return;
    }
    setBusy("saving");
    setReceipt("");
    try {
      const result = await importLocalHistory(text);
      if ("error" in result) return setReceipt(result.error);
      change("");
      setReceipt("新增 " + result.added + " 条，合并重复 " + result.duplicates + " 条，跳过 " + result.skipped + " 条。");
    } catch {
      setReceipt("暂时无法确认结果，请检查本机服务和自动归档后重试。");
    } finally {

      setBusy(null);
    }
  }

  return (
    <details className="group/history min-w-0 rounded-lg border border-rule bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 font-medium text-brand">
        <History className="size-5" aria-hidden />补录历史消息
        <ChevronDown className="ml-auto size-4 transition-transform group-open/history:rotate-180 motion-reduce:transition-none" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-rule p-4 wrap-anywhere">
        <div>
          <p className="font-medium">{group} · {teacher}</p>
          <p className="mt-1 text-sm text-ink-2">
            {scope === "teaching" ? "只选该老师的教学消息" : "选取该老师的全部文字消息"}。补录后立即自动分拣，请只导入已绑定客户群的内容。
          </p>
        </div>
        <Field label="历史聊天文本" htmlFor={id} error={error}>
          <textarea id={id} rows={5} className="field" value={text} spellCheck={false} autoComplete="off"
            disabled={!!busy} aria-describedby={id + "-help"} aria-invalid={!!error}
            onChange={event => change(event.target.value)}
            placeholder={teacher + " 2026-12-24 18:30:00\n数学课后总结\n课后作业：第六页。"} />
          <p id={id + "-help"} className="text-sm text-ink-2">
            每条首行写群昵称和完整日期时间，正文从下一行开始。按北京时间读取。粘贴或打开 UTF-8 文本，最多 256 KiB，一次可补录 300 条。
          </p>
        </Field>
        <div className="flex flex-wrap gap-2">
          <input type="file" hidden ref={picker} accept=".txt" disabled={!!busy} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void read(file);
          }} />
          <Button type="button" variant="outline" disabled={!!busy} onClick={() => picker.current?.click()}>
            <FileText aria-hidden />{busy === "reading" ? "读取中…" : "打开 .txt 文件"}
          </Button>
          {(text || error) && <Button type="button" variant="ghost" disabled={!!busy} onClick={() => change("")}>清空</Button>}
        </div>
        {!!text.trim() && !error && (
          <div className="space-y-2 border-t border-rule pt-3">
            <p aria-live="polite" className="tabular font-medium">预览 {count} 条 · 跳过 {preview.skipped} 条</p>
            {!count ? (
              <p className="text-sm text-ink-2">没有匹配的记录。请核对完整昵称、日期、时间和筛选范围。</p>
            ) : count > maxMessages ? (
              <p role="alert" className="text-sm text-danger">匹配结果超过 300 条，请按完整消息分批补录。</p>
            ) : (
              <>
                <ol tabIndex={0} aria-label="历史消息预览" className="max-h-72 divide-y divide-rule overflow-y-auto border-y border-rule">
                  {preview.messages.map(({ sentAt, body }, index) => (
                    <li className="py-3" key={index}>
                      <time className="tabular text-sm text-ink-2">{time.format(sentAt)}</time>
                      <p className="mt-1 whitespace-pre-wrap">{body}</p>
                    </li>
                  ))}
                </ol>
                <p className="text-sm text-ink-2">同群、同人、同日的相同文字会合并。纯文本无法核验群名和身份，请逐条核对。</p>
                <Button className="w-full" type="button" disabled={!canSave} onClick={save}>
                  {busy === "saving" ? "正在加入…" : "分拣并计入档案"}
                </Button>
              </>
            )}
          </div>
        )}
        {receipt && <p role="status" className="text-sm text-brand">{receipt}</p>}
      </div>
    </details>
  );
}
