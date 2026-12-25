import { expect, test, type Page } from "@playwright/test";

async function openEditor(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/courseware");
}

test("官网按授权状态提供入口，键盘切换课堂视角后仍能继续操作", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/welcome");
  await expect(page.getByRole("link", { name: "返回学习档案" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "体验一节课" })).toHaveAttribute("href", "#course");
  expect(await page.evaluate(() => {
    const lesson = document.getElementById("course")!;
    return lesson.offsetTop < innerHeight && lesson.offsetTop < document.getElementById("tools")!.offsetTop;
  })).toBe(true);
  await page.getByRole("link", { name: "体验一节课" }).press("Enter");
  await expect(page.getByRole("link", { name: "课堂体验" })).toHaveAttribute("aria-current", "location");
  await page.getByRole("button", { name: "试做一道题" }).press("Enter");
  await expect(page.getByRole("heading", { name: /随堂练习，\s*解方程/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "x = 3" })).toBeFocused();
  await page.goto("/s/e2eShareToken_0123456789");
  await page.goto("/welcome");
  await expect(page.getByRole("link", { name: "返回学习档案" })).toHaveAttribute("href", "/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("物理实验调参保留预测和解析，重置旧判定与分享链接", async ({ page }) => {
  await page.goto("/welcome?lab=motion&v=2&a=3&t=4#tools");
  const guess = page.getByLabel("先预测这段时间内的位移");
  await guess.fill("32");
  await page.getByRole("button", { name: "核对答案" }).click();
  await expect(page.getByText(/解答正确/)).toBeVisible();
  await page.getByText("逐步解析").click();
  await page.getByRole("button", { name: "分享这道题" }).click();
  await expect(page.getByLabel("复制公开题目链接")).toBeVisible();
  const slider = page.getByRole("slider", { name: "加速度" });
  await slider.press("ArrowLeft");
  await expect(guess).toHaveValue("32");
  await expect(page.getByText("总位移 28 m")).toBeVisible();
  await expect(page.getByText(/解答正确/)).toHaveCount(0);
  await expect(page.getByLabel("复制公开题目链接")).toHaveCount(0);
  await slider.press("ArrowRight");
  await expect(page.getByText(/解答正确/)).toHaveCount(0);
  await page.getByRole("button", { name: "数学 · 分步解题" }).click();
  await expect(page.getByLabel("算一算，x 等于多少？")).toHaveValue("");
});

test("手机备课切换步骤保留草稿，改动后需要重新核对，修订不会发布", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await openEditor(page);
  await expect(page.getByText(/本机排版 · 保存后可导出 PPTX/)).toBeVisible();
  await expect(page.getByText(/OpenMAIC 互动课堂 · /)).toBeVisible();
  await page.getByRole("button", { name: "载入数学示例" }).click();
  const title = page.getByLabel("课件标题");
  await title.fill("示例 · 同一节课的两次核对");
  await page.getByRole("button", { name: "删除第 4 页" }).click();
  await page.getByRole("button", { name: "撤销删除" }).click();
  await expect(page.getByLabel("页标题 4")).toHaveValue("换成负系数");
  await page.getByRole("button", { name: "准备材料", exact: true }).click();
  await page.getByLabel("讲义、错题或课堂纪要").fill("尚未使用的材料");
  await page.getByRole("button", { name: "预览保存", exact: true }).click();
  const confirm = page.getByRole("checkbox", { name: /已核对题目/ });
  await confirm.check();
  await page.getByRole("button", { name: "返回编辑" }).click();
  await expect(title).toHaveValue("示例 · 同一节课的两次核对");
  await page.getByLabel("正文 2").fill("把结果代回等式，检验一下。");
  await page.getByRole("button", { name: "预览保存", exact: true }).click();
  await expect(page.getByRole("region", { name: "课件预览" })).toContainText("把结果代回等式，检验一下。");
  await expect(confirm).not.toBeChecked();
  const save = page.getByRole("button", { name: "确认保存到教务" });
  await expect(save).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await confirm.check();
  await save.click();
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
  const original = page.url();
  await page.getByRole("button", { name: "发布到学习档案" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("学生原答、错因与解析");
  await dialog.getByRole("button", { name: "取消" }).click();
  await page.getByRole("link", { name: "另存修订版" }).click();
  await expect(page.getByText(/原版仍仅教务可见/)).toBeVisible();
  await expect(title).toHaveValue("示例 · 同一节课的两次核对");
  await expect(page.getByLabel("正文 2")).toHaveValue("把结果代回等式，检验一下。");
  await title.fill("示例 · 第二次核对");
  await page.getByRole("button", { name: "预览保存", exact: true }).click();
  await confirm.check();
  await save.click();
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
  expect(page.url()).not.toBe(original);
  await page.goto(original);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("示例 · 同一节课的两次核对");
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
});
