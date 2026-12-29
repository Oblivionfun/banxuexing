import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, route: string) {
  await page.goto(route);
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(new RegExp(route + "$"));
}
async function fitsScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("手机端从校内测评更正到教务跟进，查看链接无权查看内部记录", async ({ page, browser }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await login(page, "/admin/insights");
  await expect(page.getByRole("heading", { name: "学情中心" })).toBeVisible();
  await page.getByRole("link", { name: "AI 建议", exact: true }).click();
  await expect(page.locator("#brief")).toBeVisible();
  const scores = page.locator("#scores");
  await scores.getByText("登记校内成绩", { exact: true }).click();
  await scores.getByLabel("考试科目").selectOption({ label: "数学" });
  await scores.getByLabel("考试名称").fill("示例校内周测");
  await scores.getByLabel("实得分").fill("81");
  await scores.getByLabel("满分", { exact: true }).fill("120");
  await scores.getByLabel(/教务备注/).fill("示例限教务查阅的备注");
  await scores.getByLabel(/已核对考试/).check();
  await fitsScreen(page);
  await scores.getByRole("button", { name: "保存成绩" }).click();
  const entry = scores.locator("article").filter({ hasText: "示例校内周测" });
  await expect(entry).toContainText("81 / 120 分");
  await entry.getByText("更正成绩").click();
  await entry.getByLabel("实得分").fill("86");
  await entry.getByLabel(/已核对考试/).check();
  await entry.getByRole("button", { name: "保存成绩" }).click();
  await expect(entry).toContainText("86 / 120 分");
  await page.getByLabel("统计周期").selectOption("7");
  await page.getByLabel("查看科目").selectOption({ label: "数学" });
  await page.getByRole("button", { name: "查看", exact: true }).click();
  await expect(page).toHaveURL(/days=7/);
  const row = page.locator('[id^="record-A"]').filter({ hasText: "示例校内周测" });
  await row.getByRole("link", { name: "据此跟进" }).click();
  const arrange = page.locator("#arrange");
  await expect(arrange.getByLabel("观察与依据")).toHaveValue(/86 \/ 120 分/);
  await arrange.getByLabel("下一步怎么做").fill("核实第二步如何取向量");
  await arrange.getByLabel("负责人").fill("示例教务甲");
  await arrange.getByLabel("跟进日期").fill("2024-02-01");
  await arrange.getByLabel(/已核对内容/).check();
  await fitsScreen(page);
  await arrange.getByRole("button", { name: "保存跟进" }).click();
  await expect(page.getByText("数学 · 示例教务甲", { exact: true })).toBeVisible();
  await page.goto("/admin");
  await page.getByRole("link", { name: /到期未处理.*示例教务甲/ }).click();
  const action = page.locator("#follow article").filter({ hasText: "示例教务甲" });
  await action.getByText("记录跟进结果").click();
  await action.getByLabel("实际结果").fill("示例已完成同类题复查");
  await action.getByLabel(/已核对，转为已跟进/).check();
  await action.getByRole("button", { name: "确认完成" }).click();
  await page
    .locator("#follow summary")
    .filter({ hasText: /已跟进 ·/ })
    .click();
  await expect(page.getByText(/示例已完成同类题复查/)).toBeVisible();
  await fitsScreen(page);
  const viewer = await browser.newPage();
  try {
    await viewer.goto("/s/e2eShareToken_0123456789");
    await viewer.goto("/admin/insights");
    await expect(viewer).toHaveURL(/admin\/login/);
    for (const path of ["/", "/materials", "/materials/review", "/admin/insights"]) {
      const html = await (await viewer.request.get(path)).text();
      expect(html).not.toMatch(/示例教务甲|示例限教务查阅的备注|示例校内周测|示例已完成同类题复查/);
    }
  } finally {
    await viewer.close();
  }
});

test("按失分题再练、备课，原卷复测通过后更新学情", async ({ page, browser }) => {
  await login(page, "/admin/exams");
  await page.getByRole("button", { name: "载入向量示例" }).click();
  await page.getByRole("button", { name: "生成专项卷" }).click();
  await expect(page.locator(".exam-item")).toHaveCount(16);
  await page.getByLabel("卷名").fill("示例分点诊断");
  await page.getByLabel(/已核对题目、分值/).check();
  await page.getByRole("button", { name: "确认保存专项卷" }).click();
  await expect(page).toHaveURL(/admin\/exams\/\d+$/);
  const paper = page.url();
  const scores = page.locator("#scores");
  const editor = scores
    .locator("details")
    .filter({ has: page.locator("summary").filter({ hasText: "登记逐题成绩" }) });
  async function grade(missed: boolean) {
    await editor.getByText("登记逐题成绩").click();
    if (missed) await editor.getByLabel("第 3 题得分", { exact: true }).fill("0");
    await editor.getByRole("button", { name: "未填题按满分补齐" }).click();
    await editor.getByLabel(/教务备注/).fill("示例逐题得分内部说明");
    await editor.getByLabel(/已核对考试/).check();
    await editor.getByRole("button", { name: "保存成绩" }).click();
    await expect(scores.locator("summary strong").first()).toContainText(missed ? "95 / 100" : "100 / 100");
  }
  await grade(true);
  await page.getByRole("button", { name: "仅发布试题" }).click();
  await page.getByRole("button", { name: "确认发布" }).click();
  await expect(page.getByText(/版本 #\d+.*已发试题/)).toBeVisible();
  const viewer = await browser.newPage();
  try {
    await viewer.goto("/s/e2eShareToken_0123456789");
    const html = await (await viewer.request.get(paper.replace("/admin/", "/materials/"))).text();
    expect(html).toContain("示例分点诊断");
    expect(html).not.toMatch(/示例逐题得分内部说明|95 \/ 100 分|逐题成绩/);
  } finally {
    await viewer.close();
  }
  await scores.getByRole("link", { name: /按失分题再练/ }).click();
  await expect(page.locator("textarea#source")).toHaveValue(/参考第 3 题/);
  await expect(page.locator("textarea#source")).not.toHaveValue(/示例逐题得分内部说明|参考第 4 题/);
  await page.goto(paper);
  await scores.getByRole("link", { name: /用失分题备课/ }).click();
  await expect(page).toHaveURL(/courseware\?attempt=/);
  await expect(page.locator("textarea").first()).toHaveValue(/参考第 3 题/);
  await page.goto(paper);
  await scores.getByRole("link", { name: /查看学情中心/ }).click();
  await expect(page.locator("#priorities")).toContainText("示例分点诊断");
  await page.goto(paper);
  await grade(false);
  await expect(scores).toContainText("第 3 题本次已得满分");
  await scores.getByRole("link", { name: /查看学情中心/ }).click();
  await expect(page.getByText("同卷重做已改对 1 题")).toBeVisible();
  await expect(page.locator("#priorities")).not.toContainText("示例分点诊断");
  await fitsScreen(page);
});
