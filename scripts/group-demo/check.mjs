import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/group-demo/check-reader.mjs"], { stdio: "inherit" });
const browser = await chromium.launch({ channel: "chrome" });
const url = "http://127.0.0.1:3366";
let sample;
const testHome = await mkdtemp(join(tmpdir(), "bxx-local-check-"));
async function checkHistory(page, restart) {
  if (restart) {
    await expect(page.getByText("手动读取窗口", { exact: true })).toBeVisible();
    await expect(page.locator("article")).toHaveCount(2);
  } else {
    await page.getByLabel("完整群名").fill("伴学星示例群");
    await page.getByLabel("群内显示的完整昵称").fill("示例老师");
    await page.getByLabel(/我已获授权/).check();
    await page.getByRole("button", { name: "确认绑定到本机" }).click();
    await page.getByRole("button", { name: "共享窗口识别" }).click();
    await mockStream(page);
    await page.getByRole("button", { name: "选择客户群窗口" }).click();
    await expect(page.locator("article")).toHaveCount(1, { timeout: 15000 });
    await page.getByRole("button", { name: "停止接收" }).click();
  }
  await page.getByText("补录历史消息", { exact: true }).click();
  await page.getByLabel("历史聊天文本").fill(
    "示例老师 2025-01-02 18:02:01\n数学课后总结，复习三角形。\n示例家长 2025-01-02 18:04\n收到。");
  await expect(page.getByText("预览 1 条 · 跳过 1 条")).toBeVisible();
  const add = page.getByRole("button", { name: "分拣并计入档案" });
  await add.click();
  await expect(page.getByText(restart ? /新增 0 条，合并重复 1 条/ : /新增 1 条，合并重复 0 条/)).toBeVisible();
  const rows = page.locator("article");
  await expect(rows).toHaveCount(2);
  await expect(rows.last()).toContainText("2025-01-02");
  await expect(rows.last()).not.toContainText("收到");
  await expect(rows.last()).toContainText("课后反馈");
  await expect(page.getByText("核对并选择投递")).toHaveCount(0);
  await expect(page.getByText("已归档 2 条消息")).toBeVisible();
  console.log(restart ? "重启后目标、消息和去重结果完整。" : "本机窗口与历史消息自动归档通过。");
}
async function mockStream(page) {
  // 模拟浏览器授权的独立窗口流，测试不会请求桌面录制权限。
  await page.evaluate(async data => {
    const canvas = document.createElement("canvas");
    const image = new Image();
    image.src = data;
    await image.decode();
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0);
    const stream = canvas.captureStream(5);
    const track = stream.getVideoTracks()[0];
    track.getSettings = () => ({ displaySurface: "window" });
    navigator.mediaDevices.getDisplayMedia = async () => stream;
    window.swapGroup = () => context.clearRect(0, 0, canvas.width, 120);
    setInterval(() => track.requestFrame(), 200);
  }, sample);
}
async function check(mode) {
  const local = mode === "local" || mode === "restart";
  const app = spawn("bash", ["scripts/group-demo/run.sh", local ? "local" : mode], {
    detached: true, stdio: ["pipe", "pipe", "inherit"], env: local ? { ...process.env, HOME: testHome, BXX_AUTO_REMOTE: "0", BXX_DISABLE_WORKER: "1" } : process.env,
  });
  app.stdin.end("伴学星示例群\n示例老师\n");
  let text = "";
  app.stdout.on("data", bytes => { text += bytes; });
  const page = await browser.newPage();
  try {
    await expect.poll(async () => {
      if (app.exitCode !== null) throw new Error("本地演示站未启动");
      return text.includes("本次管理口令") && await fetch(url + "/api/health").then(r => r.ok).catch(() => false);
    }, { timeout: 25000 }).toBe(true);
    const code = text.match(/本次管理口令\s+(\w+)/)[1];
    await page.goto(url + "/admin/inbox");
    await page.getByLabel("管理口令").fill(code);
    await page.getByRole("button", { name: "进入管理" }).click();
    await page.waitForURL(url + "/admin/inbox");
    if (local) return await checkHistory(page, mode === "restart");
    const inbox = page.getByText("识别并匹配课程");
    if (mode === "sample") {
      sample = await page.locator("canvas").evaluate(c => c.toDataURL());
      await page.getByText("运行示例识别").click();
    } else {
      await mockStream(page);
      await page.getByText("选择测试群窗口").click();
    }
    await expect.poll(async () => {
      const status = await page.getByRole("status").first().innerText();
      if (/失败|停止|不完整/.test(status)) throw new Error(status);
      return inbox.count();
    }, { timeout: 16000 }).toBe(1);
    await expect(page.locator("article")).not.toContainText("收到");
    if (mode === "window") {
      await page.evaluate(() => window.swapGroup());
      await expect(page.getByText(/群名未匹配/)).toBeVisible({ timeout: 10000 });
      console.log("模拟窗口推流通过，群名消失自动停止。");
      return;
    }
    await page.getByText("运行示例识别").click();
    await expect(page.getByText(/未重复添加/)).toBeVisible({ timeout: 12000 });
    await expect(inbox).toHaveCount(1);
    await inbox.click();
    await expect(page.getByLabel("老师原文")).toHaveValue(/数学[\s\S]*二次函数[\s\S]*作业/);
    await page.getByRole("button", { name: "识别", exact: true }).click();
    await expect(page.getByRole("radio", { name: "数学" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByLabel("课后作业")).toHaveValue(/练习册第六页/);
    await page.getByLabel("开始").fill("15:00");
    await page.getByLabel("结束").fill("16:00");
    await page.getByRole("button", { name: "保存到这节课" }).click();
    await expect(page.getByRole("heading", { name: "已写入并关联课程" })).toBeVisible();
    await expect(page.getByRole("link", { name: "查看关联课程" })).toHaveAttribute("href", /^\/admin\/lessons\/\d+$/);
    await page.goto(url + "/admin/inbox?view=done");
    await page.getByText("查看关联课程").click();
    await expect(page.getByLabel("课后作业").first()).toHaveValue(/练习册第六页/);
    console.log("示例图识别、发送人筛选、去重、教务确认和课程关联通过。");
  } catch (error) {
    console.error((await page.locator("main").innerText({ timeout: 1000 }).catch(() => "")).slice(0, 320));
    throw error;
  } finally {
    await page.close();
    if (app.exitCode === null) {
      const done = once(app, "exit");
      process.kill(-app.pid, "SIGINT");
      await done;
    }
    await pause(300);
  }
}
try {
  await check("sample");
  await check("window");
  await check("local");
  await check("restart");
} finally {
  await browser.close();
  await rm(testHome, { recursive: true, force: true });
}
