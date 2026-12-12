import "server-only";
import { z } from "zod";
import { classroomRequirement, type Deck } from "@/lib/courseware";
import type { classroomConfig } from "@/lib/env";

type Config = NonNullable<ReturnType<typeof classroomConfig>>;
const cloud = "https://open.maic.chat";
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);
const statusSchema = z.object({
  status: z.enum(["queued", "running", "failed", "succeeded"]),
  result: z.object({ classroomId: identifier, warning: z.string().nullish() }).nullish(),
});

export class ClassroomError extends Error {}

// 同机部署使用固定所有者，不把浏览器 Cookie 传给上游。云端访问码只给官方域名。
async function request(config: Config, path: string, body?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  const origin = config.mode === "local" ? "http://127.0.0.1:" + config.port : cloud;
  if (config.mode === "cloud") {
    headers.set("Authorization", "Bearer " + config.code);
  } else if (config.code) {
    const auth = await fetch(origin + "/api/access-code/verify", {
      method: "POST", body: JSON.stringify({ code: config.code }), headers: new Headers(headers),
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    const cookie = auth.headers.getSetCookie().find((s) => s.startsWith("openmaic_access="));
    if (!auth.ok || !cookie) throw new ClassroomError("请检查同机 OpenMAIC 访问码。");
    headers.set("Cookie", cookie.split(";")[0]);
  }
  const response = await fetch(origin + "/api/generate-classroom" + path, {
    method: body ? "POST" : "GET",
    headers,
    body, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    const message: Record<number, string> = {
      401: "请检查 OpenMAIC 访问码。", 403: "请检查 OpenMAIC 权限或今日额度。",
      404: "当前访问码下找不到这个课堂任务。", 429: "生成任务较多，请稍后再试。",
    };
    throw new ClassroomError(message[response.status] ?? "OpenMAIC 未完成请求，请先在平台核实任务。");
  }
  return response.json();
}

export async function submitClassroom(config: Config, deck: Deck) {
  const body = JSON.stringify({ requirement: classroomRequirement(deck) });
  const data = await request(config, "", body);
  return z.object({ jobId: identifier }).parse(data).jobId;
}

export async function readClassroom(config: Config, jobId: string) {
  const data = await request(config, "/" + identifier.parse(jobId));
  const { status, result } = statusSchema.parse(data);
  if (status === "succeeded") {
    if (!result) throw new ClassroomError("生成结束，但没有返回课堂编号。");
    return { status, classroomId: result.classroomId, url: config.mode === "cloud" ? cloud + "/classroom/" + result.classroomId : "", warning: result.warning ?? "" };
  }
  return { status, classroomId: "", url: "", warning: "" };
}
