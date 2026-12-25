"use client";

import { useEffect, useRef, useState } from "react";
import { scanGroupFrame } from "@/app/admin/group-ocr-actions";
import { Button } from "@/components/ui/button";

type Target = { group: string; teacher: string; mode: "sample" | "window" };

// 示例与共享窗口走同一条图像识别链路。下游只收到像素，不接收预填的识别结果。
function drawSample(canvas: HTMLCanvasElement, { group, teacher }: Target) {
  canvas.width = 1200;
  canvas.height = 780;
  const ctx = canvas.getContext("2d")!;
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string) => styles.getPropertyValue("--" + name).trim();
  const box = (x: number, y: number, w: number, h: number, token: string) => {
    ctx.fillStyle = color(token);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 16);
    ctx.fill();
  };
  const text = (value: string, x: number, y: number, token = "ink") => {
    ctx.fillStyle = color(token);
    ctx.font = '32px "PingFang SC", sans-serif';
    ctx.fillText(value, x, y);
  };
  box(0, 0, 1200, 780, "paper");
  text(group, 48, 64);
  box(40, 156, 74, 74, "brand-tint");
  text("数", 61, 205, "brand");
  text(teacher, 144, 183, "ink-2");
  box(144, 206, 830, 186, "surface");
  text("数学课后总结", 168, 255);
  text("今天学习了二次函数的图像和性质。", 168, 309);
  text("课后作业：完成练习册第六页。", 168, 363);
  box(40, 470, 74, 74, "success-tint");
  text("家", 61, 519, "success");
  text("示例家长", 144, 497, "ink-2");
  box(144, 520, 360, 82, "surface");
  text("收到，谢谢老师。", 168, 574);
}

export function GroupDemo(target: Target) {
  const { group, teacher, mode } = target;
  const sample = mode === "sample";
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<AbortController | null>(null);
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("尚未开始");
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (sample && canvas.current) drawSample(canvas.current, { group, teacher, mode });
    return () => { session.current?.abort(); };
  }, [sample, group, teacher, mode]);

  function stop(message: string) {
    session.current?.abort();
    session.current = null;
    setActive(false);
    setStatus(message);
  }

  async function start() {
    if (session.current || !canvas.current) return;
    const screen = canvas.current;
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setActive(true);
    setStatus(sample ? "正在识别示例画面…" : "请选择测试群独立窗口…");
    const video = document.createElement("video");
    video.muted = true;
    let timer: ReturnType<typeof setTimeout>;
    let previous: string[] = [];
    let misses = 0;
    function release() {
      clearTimeout(timer);
      const stream = video.srcObject as MediaStream | null;
      stream?.getTracks().forEach(track => track.stop());
      video.srcObject = null;
      if (!sample) screen.width = screen.width;
    }
    signal.addEventListener("abort", release, { once: true });
    window.addEventListener("pagehide", () => stop("已停止"), { signal });
    async function tick() {
      if (signal.aborted) return;
      try {
        if (!sample) {
          const scale = Math.min(1.8, 1800 / Math.max(video.videoWidth, video.videoHeight));
          screen.width = Math.round(video.videoWidth * scale);
          screen.height = Math.round(video.videoHeight * scale);
          screen.getContext("2d")!.drawImage(video, 0, 0, screen.width, screen.height);
        }
        const blob = await new Promise<Blob | null>(done => screen.toBlob(done, "image/png"));
        if (signal.aborted) return;
        if (!blob || blob.size > 1_500_000) return stop("画面过大，请缩小测试群窗口后重试。");
        const form = new FormData();
        form.set("frame", blob, "frame.png");
        for (const id of previous) form.append("previous", id);
        const response = await scanGroupFrame(form);
        if (signal.aborted) return;
        if (!response.result) return stop(response.error);
        const { matched, ids, added, stable } = response.result;
        if (!matched) return stop("群名未匹配，已停止。请核对独立窗口顶部的完整群名。");
        previous = ids;
        if (added) setAdded(n => n + added);
        setStatus(added ? "已加入待确认箱，请核对文字。" : stable ? "已识别相同内容，没有重复添加。" :
          ids.length ? "发现教学消息，正在核对下一帧…" : "群名已核对，等待老师的教学消息。");
        if (sample && stable) return stop(added ? "已加入待确认箱，请核对文字。" : "已处理过该示例，未重复添加。");
        if (sample && ++misses >= 4) return stop("示例识别不完整，请重试。");
        timer = setTimeout(tick, sample ? 500 : 2500);
      } catch {
        if (!signal.aborted) stop("采集已暂停，请检查本机服务和登录状态。");
      }
    }
    try {
      if (!sample) {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: "window" }, audio: false });
        const track = stream.getVideoTracks()[0];
        if (signal.aborted || track?.getSettings().displaySurface !== "window") {
          stream.getTracks().forEach(t => t.stop());
          if (!signal.aborted) stop("只接受单个窗口，请勿共享整个屏幕或浏览器标签页。");
          return;
        }
        track.addEventListener("ended", () => stop("已停止共享"), { signal });
        video.srcObject = stream;
        await video.play();
      }
      await tick();
    } catch {
      if (!signal.aborted) stop("未能共享窗口。请在 Chrome 中允许屏幕录制，并选择独立窗口。");
    }
  }

  return <section className="space-y-4 rounded-lg border border-rule bg-surface p-5">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-medium">{sample ? "单群演示 · 示例画面" : "单群演示 · 测试窗口"}</h2>
      <span className="text-sm text-brand">本次新增 {added} 条</span>
    </div>
    <p className="text-sm text-ink-2">{target.group} · {target.teacher}</p>
    <canvas ref={canvas} aria-label="识别画面" hidden={!sample && !active} className="w-full rounded-md border border-rule" />
    <p className="text-sm text-ink-2">{sample ? "示例包含一条数学反馈和一条家长回复。仅接收指定老师的教学文字。" :
      "请仅共享已获授权的独立测试群窗口，保留群名和老师昵称。请勿切群或滚动历史记录。画面仅在本机识别。"} 离开此页会停止接收。</p>
    <Button className="w-full" type="button" onClick={() => active ? stop("已停止接收") : void start()}>
      {active ? "停止接收" : sample ? "运行示例识别" : "选择测试群窗口"}
    </Button>
    <p role="status" className="text-sm text-brand">{status}</p>
  </section>;
}
