import { truncate, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const txt = (name: string, contents: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(contents) });

async function login(page: Page, path: string) {
  await page.goto(path);
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(path);
}

async function newSet(page: Page, title: string) {
  await login(page, "/admin/upload");
  await page.getByRole("radio", { name: "数学" }).click();
  await page.getByLabel("标题", { exact: true }).fill(title);
}

test("手机混传时保留空文件和超限文件，移除失败项后才完成", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await newSet(page, "示例 · 混合上传");
  const file = page.locator("#uploader-input");
  await file.setInputFiles([txt("课堂.txt", "课堂示例"), txt("空白.txt", "")]);
  const large = testInfo.outputPath("超限.txt");
  await writeFile(large, "");
  await truncate(large, 100 * 1024 * 1024 + 1);
  await file.setInputFiles(large);
  await expect(page.getByText("超过 100 MB 上限")).toBeVisible();
  await expect(page.getByText("空文件不能上传")).toBeVisible();
  await page.getByRole("button", { name: "开始上传（1 个）" }).click();
  await expect(page.getByText("已上传 1 个", { exact: true })).toBeVisible();
  await expect(page.getByText("上传完成", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /重试失败/ })).toHaveCount(0);
  await expect(page.getByText("2 个文件无法上传", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "移除 超限.txt" }).click();
  await expect(page.getByText("空文件不能上传")).toBeVisible();
  await page.getByRole("button", { name: "移除 空白.txt" }).click();
  await expect(page.getByText("上传完成", { exact: true })).toBeVisible();
  await expect(page.getByText("已上传 1 个文件", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("link", { name: "调整顺序或删除" }).click();
  const push = page.getByRole("button", { name: "推送到企业微信群" });
  const title = page.getByLabel("标题", { exact: true });
  await title.fill("示例 · 尚未保存");
  await expect(push).toBeDisabled();
  await expect(page.getByText("请先保存资料册，再推送到群")).toBeVisible();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(push).toBeEnabled();
  await push.click();
  const preview = page.getByRole("alertdialog");
  await expect(preview.getByRole("region", { name: "推送预览" })).toContainText("示例 · 尚未保存");
  await expect(preview).not.toContainText("e2eShareToken");
  await expect(preview.getByRole("link", { name: "前往设置" })).toBeVisible();
  await preview.getByRole("button", { name: "取消" }).click();
  await expect(preview).toHaveCount(0);
});

test("重试只补传网络失败项，仍有排队文件时不结算，始终使用同一资料册", async ({ page }) => {
  await newSet(page, "示例 · 重试");
  const file = page.locator("#uploader-input");
  const requests: { name: string; target: string }[] = [];
  let attempts = 0;
  await page.route(/\/api\/upload\?setId=\d+$/, async (route) => {
    const name = decodeURIComponent(route.request().headers()["x-file-name"]);
    requests.push({ name, target: route.request().url() });
    if (name === "重试.txt" && ++attempts <= 3) {
      await route.fulfill({ status: 503, json: { error: "测试临时故障" } });
    } else {
      await route.continue();
    }
  });
  await file.setInputFiles([txt("正常.txt", "示例甲"), txt("重试.txt", "示例乙")]);
  await page.getByRole("button", { name: "开始上传（2 个）" }).click();
  const retry = page.getByRole("button", { name: "重试失败的 1 个" });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  await file.setInputFiles(txt("另选.txt", "示例甲"));
  await retry.click();
  await expect(page.getByText("已上传 2 个", { exact: true })).toBeVisible();
  await expect(page.getByText("上传完成", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "开始上传（1 个）" }).click();
  await expect(page.getByText("上传完成", { exact: true })).toBeVisible();
  await expect(page.getByText(/已上传 2 个文件，跳过 1 个重复文件/)).toBeVisible();
  expect(requests.filter(({ name }) => name === "正常.txt")).toHaveLength(1);
  expect(attempts).toBe(4);
  expect(new Set(requests.map(({ target }) => target)).size).toBe(1);
});

test("浏览器禁止两种自动复制方式时给出可手动选择的链接", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await login(page, "/admin/settings");
  await page.getByRole("button", { name: "复制链接", exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: "请手动复制链接" });
  await expect(dialog.getByLabel("待复制的链接")).toHaveValue(/\/s\/e2eShareToken_/);
  await expect(page.getByText("已复制，可以粘贴到微信群")).toHaveCount(0);
  await dialog.getByRole("button", { name: "关闭" }).click();
});
