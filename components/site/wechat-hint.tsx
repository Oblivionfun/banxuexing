"use client";

import { useSyncExternalStore } from "react";
import { Info } from "lucide-react";

type Env = "android-wechat" | "ios-wechat" | "other";

function detect(): Env {
  const ua = navigator.userAgent;
  if (!/MicroMessenger/i.test(ua)) return "other";
  return /Android/i.test(ua) ? "android-wechat" : "ios-wechat";
}

const subscribe = () => () => undefined;

/** 微信内置浏览器下载文件经常失败，提前告诉家长和老师怎么办。 */
export function WeChatDownloadHint() {
  const env = useSyncExternalStore<Env>(subscribe, detect, () => "other");
  if (env === "other") return null;
  return (
    <p className="flex gap-2 rounded-md bg-warning-tint px-3.5 py-3 text-[0.9375rem] text-warning">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {env === "android-wechat"
          ? "PDF 可以先预览，图片可长按保存。下载失败时，点右上角「···」，选择「在浏览器打开」。如需验证，请在同一浏览器打开原专属链接。"
          : "图片可长按保存，PDF 可先预览。用其他浏览器打开时，如需验证，请在那里重新打开原专属链接。"}
      </span>
    </p>
  );
}
