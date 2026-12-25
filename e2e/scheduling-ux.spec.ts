import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import Database from "better-sqlite3";

// 串行测试只清理本用例在 Playwright 临时库内新增的示例行，不使用开发库。
function fixtureCleanup() {
  const db = new Database(resolve("test-results/e2e-data/db/app.db"), { fileMustExist: true });
  const tables = ["lessons", "availability", "activity"];
  const checkpoints = tables.map((table) => {
    const row = db.prepare(`select coalesce(max(id), 0) as id from ${table}`).get() as { id: number };
    return { table, id: row.id };
  });
  return () => {
    try {
      db.transaction(() => {
        for (const { table, id } of checkpoints) db.prepare(`delete from ${table} where id > ?`).run(id);
      })();
    } finally {
      db.close();
    }
  };
}

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill("e2e-pass-123");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test("共享链接预选科目，手机时段能撤销，换周作废旧建议并逐节报告冲突", async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await login(page);
  const cleanup = fixtureCleanup();
  const teacher = await browser.newPage({ viewport: { width: 360, height: 780 } });
  const week = "/admin/scheduling?w=2031-12-29";
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (value: string) => sessionStorage.setItem("e2e-link", value) },
      });
    });
    await page.goto("/admin/scheduling");
    await page.locator("summary").filter({ hasText: "数学" }).click();
    await page.getByRole("button", { name: "复制数学填写链接" }).click();
    const link = await page.evaluate(() => sessionStorage.getItem("e2e-link"));
    expect(new URL(link!).searchParams.get("next")).toBe("/availability?subject=math");

    await teacher.goto(link!);
    await expect(teacher).toHaveURL(/\/availability\?subject=math$/);
    await expect(teacher.getByText(/北京时间/)).toBeVisible();
    const start = await teacher.getByLabel("开始时间").boundingBox();
    const end = await teacher.getByLabel("结束时间").boundingBox();
    expect(start!.y).toEqual(end!.y);
    expect(start!.height).toBeGreaterThanOrEqual(44);
    expect(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await teacher.getByRole("button", { name: "添加时段" }).click();
    const remove = teacher.getByRole("button", { name: /删除 数学 周三/ });
    await expect(remove).toBeVisible();
    expect((await remove.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await remove.click();
    await teacher.getByRole("button", { name: "取消", exact: true }).click();
    await expect(remove).toBeVisible();
    await remove.click();
    await teacher.getByRole("button", { name: "确认删除" }).click();
    await teacher.getByRole("button", { name: "撤销删除" }).click();
    await expect(remove).toBeVisible();

    await teacher.getByText("切换科目").click();
    await teacher.getByRole("navigation", { name: "选择科目" }).getByRole("link", { name: "物理" }).click();
    await expect(teacher.getByRole("heading", { name: "物理每周可上课时间" })).toBeVisible();
    await teacher.getByRole("combobox", { name: "星期", exact: true }).selectOption("4");
    await teacher.getByRole("button", { name: "添加时段" }).click();
    const removePhysics = teacher.getByRole("button", { name: /删除 物理 周四/ });
    await expect(removePhysics).toBeVisible();

    await page.goto(week);
    const generate = page.getByRole("button", { name: "生成排课建议", exact: true });
    await expect(generate).toBeInViewport();
    const apply = page.getByRole("button", { name: "把选中的 2 节加入课表" });
    await generate.click();
    await expect(apply).toBeVisible();
    await page.locator("#week").fill("2032-01-05");
    await expect(apply).toHaveCount(0);
    await page.getByRole("button", { name: "上一周", exact: true }).click();
    await expect(apply).toHaveCount(0);

    // 拦住一次真实的生成响应，切到下一周再放行。
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const delayed = page.waitForResponse((res) => res.request().method() === "POST" && res.url().includes("/admin/scheduling"));
    await page.route("**/admin/scheduling**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    });
    const sent = page.waitForRequest((req) => req.method() === "POST" && req.url().includes("/admin/scheduling"));
    await generate.click();
    await sent;
    try {
      await page.getByRole("button", { name: "下一周", exact: true }).click();
    } finally {
      release();
    }
    await delayed;
    await page.unroute("**/admin/scheduling**");
    await expect(page.locator("#week")).toHaveValue("2032-01-05");
    await expect(apply).toHaveCount(0);
    await page.getByRole("button", { name: "上一周", exact: true }).click();
    await generate.click();
    await expect(apply).toBeVisible();

    await removePhysics.click();
    await teacher.getByRole("button", { name: "确认删除" }).click();
    await expect(removePhysics).toHaveCount(0);
    await apply.click();
    await expect(page.getByText("已加入 1 节课，跳过 1 节")).toBeVisible();
    await expect(page.getByText(/物理 · 师生可上课时间已变化/)).toBeVisible();
    await page.getByRole("link", { name: /查看 .* 课表/ }).click();
    await expect(page).toHaveURL(/\/admin\/lessons\?w=2031-12-29$/);

    const clash = await page.request.post("/api/mcp/lessons", {
      headers: { Authorization: "Bearer e2e-mcp-token-0123456789abcdef0123456789" },
      data: { confirm: true, slots: [{ subject: "语文", date: "2032-01-07", startTime: "10:00", endTime: "11:00" }] },
    });
    expect(clash.ok()).toBe(true);
    await page.getByRole("button", { name: "复制这周课表到下周" }).click();
    await page.getByRole("button", { name: "确认复制" }).click();
    await expect(page.getByText("已复制 0 节课，跳过 1 节")).toBeVisible();
    await expect(page.getByText(/数学 · 与已有课程时间冲突/)).toBeVisible();
  } finally {
    await teacher.close();
    cleanup();
  }
});
