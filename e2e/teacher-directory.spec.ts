import { expect, test } from "@playwright/test";

test("教务导入简历，查看链接只能读取已发布快照，改稿和撤回不会泄露原文", async ({ page, browser }) => {
  const viewer = await browser.newPage({ viewport: { width: 360, height: 800 } });
  try {
    await viewer.goto("/teachers");
    await expect(viewer).toHaveURL(/\/denied/);
    await viewer.goto("/s/e2eShareToken_0123456789");
    await viewer.goto("/admin/teachers");
    await expect(viewer).toHaveURL(/\/admin\/login/);

    await page.goto("/admin/login");
    await page.getByLabel("管理口令").fill("e2e-pass-123");
    await page.getByRole("button", { name: "进入管理" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/subjects");
    await page.getByRole("link", { name: "老师简历库", exact: true }).last().click();
    await page.getByRole("link", { name: "新增简历" }).click();
    const name = "示例向量老师";
    await page.getByLabel("展示称呼").fill(name);
    await page.getByRole("radio", { name: "专职老师" }).click();
    await page.getByRole("checkbox", { name: "数学" }).check();
    await page.getByRole("checkbox", { name: "物理" }).check();
    const raw = "【示例原件标题】\n📚 教学经历\n▪ 教学方法：用坐标与图形讲向量\n▪ 住址：仅教务示例地址";
    await page.getByLabel("导入文本文件").setInputFiles({
      name: "example.txt", mimeType: "text/plain", buffer: Buffer.from(raw),
    });
    await expect(page.getByLabel("简历原文")).toHaveValue(raw);
    await expect(page.getByText("用坐标与图形讲向量", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "保存草稿" }).click();
    const publish = page.getByRole("button", { name: "发布到学习档案" });
    await expect(publish).toBeDisabled();
    await viewer.goto("/teachers");
    expect(await viewer.content()).not.toContain(name);
    await page.getByRole("checkbox", { name: /已获老师授权/ }).check();
    await publish.click();
    const withdraw = page.getByRole("button", { name: "撤回简历" });
    await expect(withdraw).toBeVisible();
    await viewer.goto("/subjects/math?tab=teacher");
    await expect(viewer.getByText(name, { exact: true })).toBeVisible();
    await viewer.getByRole("link", { name: "查看全部老师" }).click();
    await expect(viewer.getByText("用坐标与图形讲向量", { exact: true })).toBeVisible();
    expect(await viewer.content()).not.toMatch(/示例原件标题|仅教务示例地址/);
    expect(await viewer.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await viewer.getByRole("link", { name: "家教老师" }).click();
    await expect(viewer.getByText(name, { exact: true })).toHaveCount(0);
    await viewer.getByRole("link", { name: "专职老师" }).click();
    await expect(viewer.getByText(name, { exact: true })).toBeVisible();

    await page.getByLabel("简历原文").fill("示例未发布新版");
    await page.getByRole("button", { name: "保存草稿" }).click();
    await expect(page.getByRole("button", { name: "发布新版" })).toBeDisabled();
    await viewer.reload();
    await expect(viewer.getByText("用坐标与图形讲向量", { exact: true })).toBeVisible();
    expect(await viewer.content()).not.toContain("示例未发布新版");
    await withdraw.click();
    await expect(withdraw).toHaveCount(0);
    await viewer.reload();
    expect(await viewer.content()).not.toContain(name);
    await viewer.goto("/subjects/physics?tab=teacher");
    expect(await viewer.content()).not.toContain(name);
  } finally {
    await viewer.close();
  }
});
