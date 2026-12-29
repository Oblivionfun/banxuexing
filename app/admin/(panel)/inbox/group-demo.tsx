"use client";

import { useEffect, useRef, useState } from "react";
import { scanGroupFrame } from "@/app/admin/group-ocr-actions";
import { Button } from "@/components/ui/button";
import type { LocalTarget } from "@/lib/group-ocr";

type Target = { group: string; teacher: string; mode: "sample" | "window" } | (LocalTarget & { mode: "local"; directAvailable: boolean });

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
  const local = mode === "local";
  const [direct, setDirect] = useState(local && target.directAvailable);
  const [lastCheck, setLastCheck] = useState("");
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
    setStatus(sample ? "正在识别示例画面…" : direct ? "正在检查企微窗口…" : "请选择独立群窗口…");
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
        if (!sample && !direct) {
          if (video.readyState < 2 || !video.videoWidth || (video.srcObject as MediaStream)?.getVideoTracks()[0]?.muted)
            return stop("无法取得当前画面，已停止。请确认群窗口可见。");
          // Retina 窗口优先保留原始像素，避免二次缩放损伤较细的群名和昵称。
          const longest = Math.max(video.videoWidth, video.videoHeight);
          const scale = local && longest >= 1800 ? Math.min(1, 2200 / longest) : Math.min(1.8, 1800 / longest);
          screen.width = Math.round(video.videoWidth * scale);
          screen.height = Math.round(video.videoHeight * scale);
          screen.getContext("2d")!.drawImage(video, 0, 0, screen.width, screen.height);
        }
        const form = new FormData();
        if (direct) {
          form.set("source", "text");
        } else {
          const blob = await new Promise<Blob | null>(done => screen.toBlob(done, "image/png"));
          if (signal.aborted) return;
          if (!blob || blob.size > 1_500_000) return stop("画面过大，请缩小独立群窗口后重试。");
          form.set("frame", blob, "frame.png");
        }
        for (const id of previous) form.append("previous", id);
        const response = await scanGroupFrame(form);
        if (signal.aborted) return;
        if (!response.result) return stop(response.error);
        const { matched, ids, added, stable } = response.result;
        if (!matched) return stop("群名未匹配，已停止。请核对窗口顶部的完整群名。");
        setLastCheck(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
        previous = ids;
        if (added) setAdded(n => n + added);
        setStatus(added ? (local ? "已自动分拣并计入档案。" : "已加入待确认箱，请核对文字。") : stable ? "已识别相同内容，没有重复添加。" :
          ids.length ? "发现新文字，正在复核…" : "群名已核对，等待符合范围的文字。");
        if (sample && stable) return stop(added ? "已加入待确认箱，请核对文字。" : "已处理过该示例，未重复添加。");
        if (sample && ++misses >= 4) return stop("示例识别不完整，请重试。");
        timer = setTimeout(tick, sample ? 500 : 2500);
      } catch {
        if (!signal.aborted) stop("采集已暂停，请检查本机服务和登录状态。");
      }
    }
    try {
      if (!sample && !direct) {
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

  if (local) return <section className="min-w-0 space-y-4 rounded-lg border border-rule bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">手动读取窗口</h2>
      <span className="text-sm text-brand">{active ? "接收中" : "前台未开启"} · 新增 {added} 条</span>
    </div>
    <div className="space-y-1 wrap-anywhere">
      <p className="font-medium">{group} · {teacher}</p>
      <p className="text-sm text-ink-2">{target.scope === "sender" ? "该成员的可识别文字" : "仅教学消息"} · 窗口按{target.clock === "mac" ? "本机时区" : "北京时间"}读取</p>
    </div>
    {!target.directAvailable && !direct && <p className="rounded-md bg-brand-tint p-3 text-sm text-brand">尚未检测到读取器的辅助功能权限。可选择共享窗口。</p>}
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-paper p-1" role="group" aria-label="接收方式">
      {([true, false] as const).map(value => <Button key={String(value)} type="button" size="sm"
        disabled={active} aria-pressed={direct === value} variant={direct === value ? "default" : "ghost"}
        onClick={() => { setDirect(value); setStatus("尚未开始"); setLastCheck(""); }}>
        {value ? "直接读文字" : "共享窗口识别"}
      </Button>)}
    </div>
    <p className="text-sm leading-relaxed text-ink-2">{direct
      ? "在企业微信打开绑定的客户群，保持聊天区可见。优先读取已加载的消息文字。若系统权限不足，可改用共享窗口。"
      : "用 Chrome 选择正在显示该群的企微窗口，保留顶部完整群名和外部群说明。画面仅在本机内存识别。"}
      连续两次一致后自动归档。离开此页仅停止手动窗口读取。</p>
    <canvas ref={canvas} aria-label="识别画面" hidden={direct || !active} className="w-full rounded-md border border-rule" />
    <Button className="w-full" type="button" variant={active ? "outline" : "default"}
      onClick={() => active ? stop("已停止接收") : void start()}>
      {active ? "停止接收" : direct ? "开始读取文字" : "选择客户群窗口"}
    </Button>
    <p role="status" className="text-sm text-brand">{status}</p>
    {lastCheck && <p className="text-sm text-ink-2">上次核对窗口 · {lastCheck}（本机时间）</p>}
    <p className="border-t border-rule pt-3 text-sm text-ink-2">直接读取限当前群已加载的消息，窗口识别限当前画面。回看旧消息时请逐屏停留，等待复核。时间取自可见分隔符，缺失时记录接收时间。</p>
  </section>;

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
