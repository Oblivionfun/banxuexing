"use server";

import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasNotes } from "@/lib/lesson";
import { requireAdmin, shareUrl } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { lessons, materialSets } from "@/lib/db/schema";
import { materialCategoryLabel } from "@/lib/labels";
import {
  deleteSetting,
  getLesson,
  getMaterialSet,
  getSetting,
  logActivity,
  setSetting,
} from "@/lib/queries";
import { formatDateTime, formatDateWithWeekday } from "@/lib/time";
import { isValidWebhook, lessonMessage, materialSetMessage, sendWecomMarkdown } from "@/lib/wecom";
import type { FormState } from "./actions";

const WEBHOOK_KEY = "wecom_webhook";

const targetSchema = z.object({ kind: z.enum(["lesson", "set"]), id: z.number().int().positive() });
const confirmSchema = targetSchema.extend({ confirm: z.literal(true), version: z.string().length(64) });

type Target = z.infer<typeof targetSchema>;
export type NotifyPreview =
  | { ok: false; error: string }
  | { ok: true; text: string; version: string; configured: boolean; lastSent?: string };

// 每次都从数据库构造实际消息，避免接收客户端传来的正文或群地址。
function prepareNotification({ kind, id }: Target) {
  const webhook = getSetting(WEBHOOK_KEY) ?? "";
  let notifiedAt: Date | null;
  let updatedAt: Date;
  let fileIds: string[];

  let content: string;
  switch (kind) {
    case "lesson": {
      const found = getLesson(id);
      if (!found) return { ok: false as const, error: "这节课不存在" };
      const { lesson } = found;
      if (lesson.status !== "done") return { ok: false as const, error: "请先核实课程已上，再预览纪要推送" };
      if (!hasNotes(lesson)) {
        return { ok: false as const, error: "这节课还没有纪要内容，写好后再推送" };
      }
      notifiedAt = lesson.notifiedAt;
      updatedAt = lesson.updatedAt;
      fileIds = found.files.map((file) => file.id);
      content = lessonMessage({
        subjectName: lesson.subject.name,
        teacherName: lesson.subject.teacherName,
        dateText: formatDateWithWeekday(lesson.date),
        topic: lesson.topic,
        summary: lesson.summaryMd,
        homework: lesson.homework,
        prep: lesson.prep,
        link: shareUrl(`/lessons/${id}`),
      });
      break;
    }
    case "set": {
      const found = getMaterialSet(id);
      if (!found) return { ok: false as const, error: "资料册不存在" };
      if (!found.files.length) return { ok: false as const, error: "资料册还没有文件，上传后再推送" };
      notifiedAt = found.set.notifiedAt;
      updatedAt = found.set.updatedAt;
      fileIds = found.files.map((file) => file.id);
      content = materialSetMessage({
        subjectName: found.subject.name,
        categoryText: materialCategoryLabel(found.set.category),
        title: found.set.title,
        fileCount: found.files.length,
        note: found.set.note,
        link: shareUrl(`/materials/${id}`),
      });
      break;
    }
  }
  const version = createHash("sha256")
    .update(JSON.stringify([kind, id, webhook, content, fileIds, updatedAt, notifiedAt]))
    .digest("hex");
  return { ok: true as const, webhook, content, version, notifiedAt };
}

export async function previewNotifyAction(input: Target): Promise<NotifyPreview> {
  await requireAdmin();
  const target = targetSchema.safeParse(input);
  if (!target.success) return { ok: false, error: "请刷新后重新选择要推送的内容" };
  const message = prepareNotification(target.data);
  if (!message.ok) return message;
  // 只显示正文和链接用途，预览不返回机器人地址或档案口令。
  const text = message.content
    .replace(/\n\n\[打开[^\n]+$/u, "\n\n附学习档案查看链接")
    .replaceAll("**", "").replaceAll('<font color="warning">', "").replaceAll("</font>", "")
    .replace(/^> /gm, "");
  return {
    ok: true, text, version: message.version, configured: isValidWebhook(message.webhook),
    lastSent: message.notifiedAt ? formatDateTime(message.notifiedAt) : undefined,
  };
}

export async function notifyAction(input: z.infer<typeof confirmSchema>): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return { error: "请先预览并确认推送内容" };
  const { kind, id, version } = parsed.data;
  const message = prepareNotification(parsed.data);
  if (!message.ok) return { error: message.error };
  if (message.version !== version) return { error: "内容、发送记录或群机器人已变更，请重新预览后再推送" };
  const { webhook, content } = message;
  if (!isValidWebhook(webhook)) return { error: "请先到设置页填写企业微信群机器人地址" };

  const result = await sendWecomMarkdown(webhook, content);
  if (!result.ok) return { error: result.error };

  const db = getDb();
  if (kind === "lesson") {
    db.update(lessons).set({ notifiedAt: new Date() }).where(eq(lessons.id, id)).run();
  } else {
    db.update(materialSets).set({ notifiedAt: new Date() }).where(eq(materialSets.id, id)).run();
  }
  logActivity({
    action: "notify.wecom",
    entityType: kind,
    entityId: id,
    summary: kind === "lesson" ? "把课程纪要推送到了企业微信群" : "把新资料推送到了企业微信群",
  });
  revalidatePath("/admin", "layout");
  return { message: "已推送到企业微信群" };
}

export async function saveWebhookAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const url = String(formData.get("webhook") ?? "").trim();
  if (url === "") {
    deleteSetting(WEBHOOK_KEY);
    revalidatePath("/admin/settings");
    return { ok: true, message: "已清除群机器人" };
  }
  if (!isValidWebhook(url)) {
    return {
      error: "地址格式不对",
      fieldErrors: {
        webhook: "应以 https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key= 开头，在群机器人详情里复制",
      },
    };
  }
  setSetting(WEBHOOK_KEY, url);
  logActivity({ action: "settings.webhook", entityType: "settings", entityId: WEBHOOK_KEY, summary: "设置了企业微信群机器人" });
  revalidatePath("/admin/settings");
  return { ok: true, message: "已保存" };
}

export async function testWebhookAction(input: { confirm: true; expected: string }): Promise<{ error?: string; message?: string }> {
  await requireAdmin();
  const webhook = getSetting(WEBHOOK_KEY);
  if (!webhook) return { error: "请先保存群机器人地址" };
  if (input?.confirm !== true || input.expected !== webhook) return { error: "请刷新后重新核对群机器人地址" };
  const result = await sendWecomMarkdown(
    webhook,
    `**伴学星 学习档案**\n> 群机器人已连接。课程纪要和新资料可以经教务确认后推送到这个群。\n\n[打开学习档案](${shareUrl()})`,
  );
  return result.ok ? { message: "测试消息已发送，请到群里查看" } : { error: result.error };
}
