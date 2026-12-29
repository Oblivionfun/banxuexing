import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";

const title = "示例 · 等式离线课堂";
const lecture = '代入检验，保留 <a href="https://example.invalid">原式</a> 字样。';

async function saveExample(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/courseware");
  await page.getByRole("button", { name: "载入数学示例" }).click();
  await page.getByLabel("课件标题").fill(title);
  await page.getByLabel("正文 2").fill(lecture);
  await page.getByRole("checkbox", { name: /已核对题目/ }).check();
  await page.getByRole("button", { name: "确认保存到教务" }).click();
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
}

async function playOffline(player: Page, file: string) {
  const errors: string[] = [];
  player.on("pageerror", error => errors.push(error.message));
  player.on("request", request => {
    if (/^https?:/.test(request.url())) errors.push(request.url());
  });
  player.on("websocket", socket => errors.push(socket.url()));
  await player.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", event => {
      throw new Error("课堂触发了内容安全策略 " + event.violatedDirective);
    });
  });
  await player.goto(pathToFileURL(file).href);
  const button = (name: string) => player.getByRole("button", { name, exact: true });
  const progress = player.getByRole("progressbar", { name: "课堂进度" });
  const answer = player.getByLabel("我的答案");
  const fits = () => player.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  await expect(player.getByRole("heading", { name: title })).toBeVisible();
  await expect(progress).toHaveAttribute("max", "5");
  expect(await fits()).toBe(true);
  await button("开始学习").click();
  await expect(progress).toHaveAttribute("value", "2");
  await expect(player.getByText(/要保持等式成立/)).toBeHidden();
  await answer.fill("x = 5");
  await answer.press("ArrowRight");
  await expect(answer).toBeFocused();
  await button("查看解析").click();
  await expect(player.getByText(/要保持等式成立/)).toBeVisible();
  expect(await fits()).toBe(true);
  await button("收起解析").click();
  await button("下一页").click();
  await expect(player.getByText(lecture)).toBeVisible();
  await expect(player.getByRole("link")).toHaveCount(0);
  expect(await fits()).toBe(true);
  await player.keyboard.press("ArrowLeft");
  await expect(answer).toHaveValue("x = 5");
  await player.keyboard.press("PageDown");
  await expect(progress).toHaveAttribute("value", "3");
  await button("目录").click();
  await player.getByRole("button", { name: /换成负系数/ }).click();
  await expect(answer).toHaveValue("");
  await button("回到首页").click();
  await player.reload();
  await button("开始学习").click();
  await expect(answer).toHaveValue("");
  expect(errors).toEqual([]);
}

test("教务下载 OpenMAIC 课堂包和离线课堂，发布后查看端仍无下载权限，手机断网可自测", async ({ page, browser }, info) => {
  await saveExample(page);
  async function download(name: string, extension: string) {
    const link = page.getByRole("link", { name, exact: true });
    const [file] = await Promise.all([page.waitForEvent("download"), link.click()]);
    expect(file.suggestedFilename().endsWith(extension)).toBe(true);
    const path = info.outputPath(file.suggestedFilename());
    await file.saveAs(path);
    return { path, url: (await link.getAttribute("href"))! };
  }
  const archive = await download("下载课堂包", ".maic.zip");
  const html = await download("下载离线课堂", ".html");
  const zip = await JSZip.loadAsync(await readFile(archive.path), { checkCRC32: true });
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  expect(manifest.stage.name).toBe(title);
  expect(manifest.scenes).toMatchObject([
    { type: "slide" }, { type: "quiz" }, { type: "slide" }, { type: "quiz" }, { type: "quiz" },
  ]);

  const viewer = await browser.newPage();
  try {
    for (const file of [archive, html]) expect((await viewer.request.get(file.url)).status()).toBe(401);
    await viewer.goto("/s/e2eShareToken_0123456789");
    await page.getByRole("button", { name: "发布到学习档案" }).click();
    await page.getByRole("button", { name: "确认发布" }).click();
    const published = page.getByRole("link", { name: /查看发布效果/ });
    await expect(published).toBeVisible();
    await viewer.goto((await published.getAttribute("href"))!);
    await expect(viewer.getByRole("heading", { name: title })).toBeVisible();
    await expect(viewer.getByRole("link", { name: /下载课堂包|下载离线课堂/ })).toHaveCount(0);
    for (const file of [archive, html]) expect((await viewer.request.get(file.url)).status()).toBe(403);
    await page.getByRole("button", { name: "撤回课件" }).click();
    await page.getByRole("button", { name: "确认撤回" }).click();
    await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
  } finally {
    await viewer.close();
  }

  const phone = await browser.newPage({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true, offline: true });
  try {
    await playOffline(phone, html.path);
  } finally {
    await phone.close();
  }
});
