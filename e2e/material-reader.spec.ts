import { expect, test } from "@playwright/test";

test("移动端打开本机 PDF，按页摘录，支持导入 OCR 文字，文件不自动上传", async ({ page }) => {
  expect((await page.request.get("/api/admin/pdf-worker")).status()).toBe(401);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.setContent('<p style="break-after:page">Example page one</p><p>Example page two</p>');
  const pdf = await page.pdf({ format: "A4" });
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/exams");
  const sent: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST") sent.push(new URL(request.url()).pathname);
  });
  const input = page.getByLabel("打开本机材料");
  const excerpt = page.getByLabel("摘录文字");
  const source = page.getByLabel("核对学习材料", { exact: true });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  expect((await page.request.get("/api/admin/pdf-worker")).ok()).toBe(true);
  await input.setInputFiles({ name: "example.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(excerpt).toHaveValue(/Example page one/, { timeout: 15000 });
  await button("下一页").click();
  await expect(excerpt).toHaveValue(/Example page two/);
  await button("放大预览").click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button("加入摘录").click();
  await expect(source).toHaveValue("Example page two");
  await button("关闭材料").click();
  await expect(excerpt).toHaveCount(0);

  const text = "甲".repeat(4000) + "示例平面向量习题";
  await input.setInputFiles({ name: "示例摘录.txt", mimeType: "text/plain", buffer: Buffer.from(text) });
  await button("下一段").click();
  await expect(excerpt).toHaveValue("示例平面向量习题");
  await excerpt.evaluate((field: HTMLTextAreaElement) => { field.focus(); field.setSelectionRange(2, 6); });
  await button("加入摘录").click();
  await expect(source).toHaveValue("Example page two\n\n平面向量");
  expect(sent).toEqual([]);
});
