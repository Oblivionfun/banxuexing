import { expect, test } from "@playwright/test";

const file = (name: string, text: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

test("补录多次课的进度和附件，识别异名、去重、重试并带入组卷", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin/upload");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await page.getByRole("link", { name: "批量补录历史进度" }).click();
  await page.getByRole("radio", { name: "数学" }).click();
  const source = page.getByLabel("多节课的反馈");
  const preview = page.getByRole("button", { name: "预览并配资料" });
  const submit = page.getByRole("button", { name: "确认归档并上传" });
  const lessons =
    "📅上课时间：\n2024年9月3日\n👩‍🏫授课主题：\n（1）示例 · 向量复习\n课堂反馈：向量基底。\n上课日期：2024-09-04\n授课主题：示例 · 坐标运算\n课堂反馈：已掌握模长。";
  await source.fill(lessons + "\n学生姓名：其他学生\n上课时间：2024-09-06\n授课主题：听写\n作业：复习");
  await preview.click();
  await expect(page.getByText(/姓名与当前档案不符/)).toBeVisible();
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "移除第 3 节" }).click();
  await expect(page.getByLabel("上课日期").first()).toHaveValue("2024-09-03");
  await expect(page.getByLabel("授课主题").last()).toHaveValue("示例 · 坐标运算");
  const inputs = page.locator('input[type="file"]');
  const f = file("示例笔记.txt", "向量基底");
  await inputs.first().setInputFiles([f, file("示例备份.txt", "向量基底")]);
  await inputs.last().setInputFiles(file("示例习题.txt", "求模长"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  let requests = 0;
  await page.route(/\/api\/upload\?setId=\d+$/, async (route) => {
    requests++;
    if (decodeURIComponent(route.request().headers()["x-file-name"]) === "示例习题.txt" && requests <= 3) {
      await route.fulfill({ status: 503, json: { error: "模拟网络故障" } });
    } else await route.continue();
  });
  await submit.click();
  await expect(page.getByText(/新建 2 本笔记/)).toBeVisible();
  await page.getByRole("button", { name: /重试失败的 1 个文件/ }).click();
  await expect(page.getByText(/已上传 2 个文件，跳过 1 个重复/)).toBeVisible();
  expect(requests).toBe(4);
  const exams = page.getByRole("link", { name: "用本批笔记组卷" });
  await expect(exams).toHaveAttribute("href", /^\/admin\/exams\?sets=\d+,\d+$/);
  const href = await exams.getAttribute("href");
  await page.getByRole("button", { name: "继续补录" }).click();
  await source.fill(lessons);
  await preview.click();
  await submit.click();
  await expect(page.getByText(/新建 0 本笔记，跳过 2 条重复/)).toBeVisible();
  await expect(exams).toHaveAttribute("href", href!);
  await page.getByRole("link", { name: /2024-09-04 · 示例 · 坐标运算/ }).click();
  await expect(page.getByLabel("备注")).toHaveValue("课堂反馈：已掌握模长。");
  await expect(page.getByText("示例习题.txt", { exact: true })).toBeVisible();
  await expect(page.getByText("示例笔记.txt", { exact: true })).toHaveCount(0);
  await page.goto(href!);
  await expect(page.getByLabel("核对学习材料")).toHaveValue(/向量基底/);
  await expect(page.getByLabel("核对学习材料")).toHaveValue(/已掌握模长/);
  await expect(page.getByLabel("打开档案附件").locator("option")).toHaveCount(3);
  await page.getByRole("button", { name: "生成专项卷" }).click();
  await expect(page.locator(".exam-item")).toHaveCount(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto("/admin/insights?days=7&end=2024-09-04");
  const recent = page.getByRole("region", { name: "近期学习进度" });
  await expect(recent.getByRole("listitem").first()).toContainText("已掌握模长");
  await expect(recent.getByRole("listitem").last()).toContainText("向量基底");
  await expect(page.locator("dl").filter({ hasText: "已上课程" }).locator("dd a").first()).toHaveText("0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: /用近期 2 份材料组卷/ }).click();
  await expect(page.getByLabel("核对学习材料")).toHaveValue(/已掌握模长[\s\S]*向量基底/);
});
