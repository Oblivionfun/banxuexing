import { expect, test, type Page } from "@playwright/test";

async function openDesk(page: Page, width: number) {
  await page.setViewportSize({ width, height: 850 });
  await page.goto("/admin");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page.getByRole("heading", { name: "今日待办" })).toBeVisible();
}

test("工作台只保留三个日常入口，切换导入方式会保护草稿", async ({ page }) => {
  await openDesk(page, 1440);
  const sidebar = page.getByRole("navigation", { name: "管理导航" });
  const daily = sidebar.locator("div").filter({ has: page.getByRole("heading", { name: "日常处理" }) });
  await expect(daily.getByRole("link")).toHaveText(["今日待办", "学情中心", "导入群消息"]);
  await expect(sidebar.getByRole("link", { name: /待确认箱|历史补录|排课助手/ })).toHaveCount(0);
  await expect(page.locator('a[href="/admin/inbox"]')).toHaveCount(1);
  await expect(page.locator('a[href="/admin/scheduling"]')).toHaveCount(0);
  const entry = daily.getByRole("link", { name: "导入群消息" });
  await entry.click();
  const modes = page.getByRole("navigation", { name: "导入方式" });
  const single = modes.getByRole("link", { name: "单条识别" });
  const batch = modes.getByRole("link", { name: "批量补录" });
  await expect(single).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "返回待确认箱" })).toHaveCount(0);
  const raw = page.getByLabel("老师原文");
  await raw.fill("未保存的单条反馈");
  page.once("dialog", dialog => dialog.dismiss());
  await batch.click();
  await expect(raw).toHaveValue("未保存的单条反馈");
  page.once("dialog", dialog => dialog.accept());
  await batch.click();
  await expect(page).toHaveURL(/\/admin\/history$/);
  await expect(batch).toHaveAttribute("aria-current", "page");
  await expect(entry).toHaveAttribute("aria-current", "page");
  const history = page.getByLabel("多节课的反馈");
  await history.fill("未保存的历史反馈");
  page.once("dialog", dialog => dialog.dismiss());
  await single.click();
  await expect(history).toHaveValue("未保存的历史反馈");
  await history.clear();
  await single.click();
  await expect(raw).toHaveValue("");
  await sidebar.getByRole("link", { name: "课程与纪要" }).click();
  await expect(page.getByRole("button", { name: "复制上周课表到这周" })).toBeVisible();
  await expect(page.locator('a[href^="/admin/scheduling"]')).toHaveCount(0);
});

test("窄屏更多与侧栏一致，消息入口始终可点且独立高亮", async ({ page }) => {
  await openDesk(page, 320);
  const bottom = page.getByRole("navigation", { name: "管理快捷导航" });
  const inbox = page.getByRole("banner").getByRole("link", { name: /^待确认箱/ });
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fits()).toBe(true);
  await bottom.getByRole("link", { name: "更多" }).click();
  await expect(page.getByRole("heading", { name: "更多" })).toBeVisible();
  await expect(page.locator('main a:is([href="/admin/inbox"],[href="/admin/history"],[href="/admin/scheduling"])')).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: /导入群消息/ }).click();
  await page.getByRole("link", { name: "批量补录" }).click();
  await expect(page.getByLabel("多节课的反馈")).toBeVisible();
  expect(await fits()).toBe(true);
  await expect(inbox).toBeInViewport();
  const box = await inbox.boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(44);
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await inbox.click();
  await expect(page.getByRole("heading", { name: "待确认箱" })).toBeVisible();
  await expect(inbox).toHaveAttribute("aria-current", "page");
  await expect(bottom.locator("[aria-current]")).toHaveCount(0);
  expect(await fits()).toBe(true);
});
