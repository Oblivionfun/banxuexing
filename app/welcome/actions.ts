"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createRateLimiter } from "@/lib/rate-limit";
import { createDemoRequest } from "@/lib/services/demo-requests";

const limiter = createRateLimiter({ maxFailures: 5, windowMs: 600000, lockMs: 600000 });
const schema = z.object({
  requestKey: z.uuid(),
  organization: z.string().trim().min(1).max(60),
  contact: z.string().trim().min(5).max(80),
  topic: z.enum(["排课与改课", "课后反馈", "学习报告", "复习备课"]),
});

type RequestState = { ok?: boolean; error?: string };

export async function requestDemo(_previous: RequestState, form: FormData): Promise<RequestState> {
  const ip = (await headers()).get("x-real-ip") || "local";
  if (!limiter.check(ip).allowed) return { error: "提交次数过多，请十分钟后再试。" };
  limiter.fail(ip);
  const fields = schema.safeParse(Object.fromEntries(form));
  if (!fields.success) return { error: "请填写机构名称和有效的联系方式，选择演示内容。" };
  try {
    createDemoRequest(fields.data);
    return { ok: true };
  } catch {
    return { error: "预约未保存，请稍后重新提交。" };
  }
}
