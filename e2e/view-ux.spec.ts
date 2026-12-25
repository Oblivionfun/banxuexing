import { resolve } from "node:path";
import Database from "better-sqlite3";
import { expect, test, type Page } from "@playwright/test";
import { addDays, todayKey, weekStart } from "../lib/time";

const share = "/s/e2eShareToken_0123456789";
const small = { width: 390, height: 844 };

function openFixture() {
  return new Database(resolve("test-results/e2e-data/db/app.db"), { fileMustExist: true });
}

function lesson(date: string, topic: string, status: "planned" | "done", summary = "") {
  const db = openFixture();
  try {
    const id = db.prepare(`INSERT INTO lessons(student_id, subject_id, date, start_time, end_time, status,
      topic, summary_md, created_at, updated_at) VALUES(1, (SELECT id FROM subjects WHERE slug='math'),
      ?, '17:00', '18:00', ?, ?, ?, ?, ?)`).run(date, status, topic, summary, Date.now(), Date.now()).lastInsertRowid;
    return Number(id);
  } finally {
    db.close();
  }
}

async function admin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function noOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
}

test("学习回顾改日期后下载与统计一致，课次返回时保留范围、焦点和栏目", async ({ page }) => {
  await page.setViewportSize(small);
  await page.goto(share);
  const title = "示例 · 回顾里的圆锥曲线";
  lesson("2022-04-03", title, "done", "示例：复习焦点和准线的关系。".repeat(35));
  await page.goto("/materials/review");
  await page.getByLabel("截止日期").fill("2022-04-04");
  await expect(page.getByRole("link", { name: "下载 21 天 PDF" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "下载 21 天 PDF" })).toBeDisabled();
  await page.getByRole("button", { name: "更新范围" }).click();
  await expect(page.getByRole("link", { name: "下载 21 天 PDF" })).toHaveAttribute("href", "/api/reports/study?range=recent&end=2022-04-04");
  await expect(page.getByText(/完成 1 节课，共 60 分钟/)).toBeVisible();
  const row = page.getByRole("link", { name: new RegExp(title) });
  await row.click();
  await expect(page.getByRole("navigation", { name: "主导航" }).getByRole("link", { name: "资料" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "返回学习回顾" }).click();
  await expect(page.getByLabel("截止日期")).toHaveValue("2022-04-04");
  await expect(row).toBeFocused();
  await noOverflow(page);

  await page.goto("/schedule?w=2022-04-03");
  const weekRow = page.getByRole("link", { name: new RegExp(title) });
  await weekRow.click();
  await expect(page.getByRole("navigation", { name: "主导航" }).getByRole("link", { name: "课表" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "返回课表" }).click();
  await expect(page).toHaveURL(/schedule\?w=2022-04-03$/);
  await expect(weekRow).toBeFocused();

  await page.goto("/subjects/math");
  const excerpt = page.getByRole("link", { name: new RegExp(title) }).locator(".line-clamp-3");
  expect((await excerpt.boundingBox())!.height).toBeLessThanOrEqual(81);
  await noOverflow(page);
});

test("资料按文件名和类型检索，混合册先列文档，返回时恢复筛选", async ({ page }) => {
  await page.setViewportSize(small);
  await page.goto(share);
  const headers = { Authorization: "Bearer e2e-mcp-token-0123456789abcdef0123456789" };
  const result = await page.request.post("/api/mcp/material-sets", {
    headers, data: { subject: "数学", category: "notes", title: "示例 · 图文混合资料" },
  });
  const setId = (await result.json()).data.id;
  for (const [name, data] of [
    ["示例插图.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64")],
    ["示例指数A卷.pdf", Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF")],
  ] as const) {
    const file = await page.request.post("/api/mcp/uploads?setId=" + setId, {
      headers: { ...headers, "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-size": String(data.length) },
      data,
    });
    expect(file.ok()).toBe(true);
  }
  await page.goto("/materials");
  await page.getByRole("button", { name: "数学", exact: true }).click();
  await page.getByLabel("文件类型").selectOption("pdf");
  await page.getByLabel("搜索资料").fill("指数a卷");
  const row = page.getByRole("link", { name: /示例 · 图文混合资料/ });
  await expect(row).toBeInViewport();
  await row.click();
  const preview = page.getByRole("link", { name: "预览" });
  await expect(preview).toBeVisible();
  await expect(preview).toBeFocused();
  const box = (await preview.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y).toBeLessThan((await page.getByRole("button", { name: /查看第 1 张/ }).boundingBox())!.y);
  await noOverflow(page);
  await page.getByRole("link", { name: "图片 1" }).click();
  await expect(page).toHaveURL(/#pictures$/);
  await page.getByRole("link", { name: "返回资料列表" }).click();
  await expect(page.getByLabel("文件类型")).toHaveValue("pdf");
  await expect(page.getByLabel("搜索资料")).toHaveValue("指数a卷");
  await expect(page.getByRole("button", { name: "数学", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(row).toBeFocused();
  await noOverflow(page);
  await page.getByLabel("文件类型").selectOption("image");
  await page.getByLabel("搜索资料").fill("示例插图");
  await row.click();
  const image = page.getByRole("button", { name: /示例插图/ });
  await expect(image).toBeFocused();
  await expect(image).toBeInViewport();
  expect(await image.evaluate(button => button.closest("li")?.id)).toBe(new URL(page.url()).hash.slice(1));
});

test("教务核实已过排课，补纪要前可采用草稿，未保存时禁止发送旧版本", async ({ page }) => {
  await page.setViewportSize(small);
  await admin(page);
  const id = lesson(addDays(todayKey(), -2), "示例 · 确认这节课", "planned");
  await page.goto("/admin?queue=verify");
  const work = page.getByRole("region", { name: "课程待办" });
  await work.getByRole("button", { name: /确认这节课/ }).click();
  const submit = work.getByRole("button", { name: "确认本节状态" });
  await expect(submit).toBeDisabled();
  await work.getByRole("radio", { name: "已上课，待补纪要" }).check();
  await submit.click();
  await expect(work.getByText("已核实")).toBeVisible();
  await expect(work.getByRole("button", { name: /确认这节课/ })).toHaveCount(0);
  await work.getByRole("link", { name: "现在补纪要" }).click();
  await expect(page).toHaveURL(new RegExp("/admin/lessons/" + id));
  await expect(page.getByLabel("本节内容")).toHaveValue("");
  await page.getByLabel("本节内容").fill("讲解二次函数。\n布置作业：示例练习册第 5 页");
  await expect(page.getByLabel("课后作业")).toHaveValue("");
  await page.getByRole("button", { name: "填入课后作业" }).click();
  await expect(page.getByLabel("课后作业")).toHaveValue("示例练习册第 5 页");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  const send = page.getByRole("button", { name: "推送到企业微信群" });
  await expect(send).toBeEnabled();
  await page.getByLabel("计划内容").fill("这段尚未保存");
  await expect(send).toBeDisabled();
  await noOverflow(page);
  await page.goto("/assignments");
  await expect(page.getByText("示例练习册第 5 页")).toBeVisible();
  await page.goto("/admin/lessons?w=" + weekStart(todayKey()));
  await noOverflow(page);
});
