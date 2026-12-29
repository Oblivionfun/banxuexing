import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const SHARE_PATH = "/s/e2eShareToken_0123456789";
const PASSCODE = "e2e-pass-123";

// 两张不同的 1×1 PNG，用来测试多文件上传
const PNG_A = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);
const PNG_B = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC",
  "base64",
);

function todayInBeijing(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(new Date());
}

async function loginAdmin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("管理口令").fill(PASSCODE);
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

test.describe.configure({ mode: "serial" });

test("没有链接时提示用专属链接打开，点开链接后可以浏览", async ({ page }) => {
  await page.goto("/schedule");
  await expect(page).toHaveURL(/\/denied/);
  await expect(page.getByRole("heading", { name: "请用工作人员发给您的链接打开" })).toBeVisible();

  await page.goto("/s/wrong-token-value");
  await expect(page.getByRole("heading", { name: "这个链接已经失效" })).toBeVisible();

  await page.goto(SHARE_PATH);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("的学习档案");
  await page.getByRole("navigation", { name: "主导航" }).getByRole("link", { name: "课表" }).click();
  await expect(page.getByRole("heading", { name: "课表", level: 1 })).toBeVisible();
});

test("口令错误会提示，登录后上传多张照片，家长端能看大图", async ({ page }) => {
  await page.goto("/admin/upload");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("管理口令").fill("not-the-passcode");
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "口令不对" })).toBeVisible();

  await page.getByLabel("管理口令").fill(PASSCODE);
  await page.getByRole("button", { name: "进入管理" }).click();
  await expect(page).toHaveURL(/\/admin\/upload/);

  await page.getByRole("radio", { name: "数学" }).click();
  await page.getByLabel("标题").fill("E2E 课本第一章");
  await page.locator("#uploader-input").setInputFiles([
    { name: "第一页.png", mimeType: "image/png", buffer: PNG_A },
    { name: "第二页.png", mimeType: "image/png", buffer: PNG_B },
  ]);
  await page.getByRole("button", { name: /开始上传（2 个）/ }).click();
  await expect(page.getByText("上传完成")).toBeVisible();

  await page.getByRole("link", { name: "看看家长端效果" }).click();
  await expect(page.getByRole("heading", { name: "E2E 课本第一章" })).toBeVisible();
  await expect(page.getByRole("button", { name: /查看第 2 张/ })).toBeVisible();
  await page.getByRole("button", { name: /查看第 1 张/ }).click();
  await expect(page.getByRole("button", { name: "下载原图" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "下载原图" })).toBeHidden();

  const zip = await page.request.get(
    (await page.getByRole("link", { name: "打包下载全部" }).getAttribute("href")) as string,
  );
  expect(zip.status()).toBe(200);
  expect(zip.headers()["content-type"]).toBe("application/zip");
});

test("可以把照片直接拖进上传区", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/upload");
  await page.getByRole("radio", { name: "数学" }).click();

  const dataTransfer = await page.evaluateHandle((base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "拖进来的照片.png", { type: "image/png" }));
    return transfer;
  }, PNG_A.toString("base64"));

  await page.dispatchEvent("label[for=uploader-input]", "drop", { dataTransfer });
  await expect(page.getByText("拖进来的照片.png")).toBeVisible();
  await expect(page.getByText("等待上传")).toBeVisible();
});

test("粘贴老师总结自动拆分，保存后家长端出现老师布置", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/lessons/new");
  await page.getByRole("radio", { name: "英语" }).click();
  await page.getByLabel("日期").fill(todayInBeijing());
  await page.getByLabel("开始").fill("09:00");
  await expect(page.getByLabel("结束")).toHaveValue("10:30");

  await page
    .getByLabel("老师原文")
    .fill("今天讲了一般过去时，孩子掌握得不错。\n作业：背诵 Unit 3 单词\n完成阅读 B 篇\n下节课：带英汉词典");
  await page.getByRole("button", { name: "整理到下面" }).click();
  await expect(page.getByLabel("课后作业")).toHaveValue("背诵 Unit 3 单词\n完成阅读 B 篇");
  await expect(page.getByLabel("下节课准备")).toHaveValue("带英汉词典");
  await page.getByLabel("主题（可选）").fill("一般过去时");
  await page.getByRole("button", { name: "确认已上课" }).click();

  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/lessons\/\d+\?saved=1/);
  const lessonId = /\/admin\/lessons\/(\d+)/.exec(page.url())?.[1];

  await page.goto(`/lessons/${lessonId}`);
  await expect(page.getByRole("heading", { name: "一般过去时", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "老师布置" })).toBeVisible();
  await expect(page.getByText("背诵 Unit 3 单词")).toBeVisible();
  await expect(page.getByText("带英汉词典")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("region", { name: "老师最近布置" })).toContainText("背诵 Unit 3 单词");
});

test("导入老师的课前计划：识别科目和日期，新建课程并在家长端显示课前准备", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/import");
  await page
    .getByLabel("老师原文")
    .fill("家长您好，我是数学林老师。明天19:00的课前反馈如下：\n1. 本次计划讲：学习函数的奇偶性\n2. 课前准备：带上数学教材");
  await page.getByRole("button", { name: "识别" }).click();

  await expect(page.getByRole("radio", { name: "课前计划" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: "数学" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: /新建一节课/ })).toBeChecked();
  await expect(page.getByLabel("开始")).toHaveValue("19:00");
  await expect(page.getByLabel("结束")).toHaveValue("20:30");
  await expect(page.getByLabel("课前准备")).toHaveValue("带上数学教材");
  const teacher = page.getByLabel(/同时把数学老师改成“林老师”/);
  await expect(teacher).not.toBeChecked();
  await teacher.check();
  await page.getByRole("radio", { name: "物理" }).click();
  await expect(page.getByLabel(/同时把物理老师改成“林老师”/)).not.toBeChecked();
  await page.getByRole("radio", { name: "数学" }).click();
  await expect(teacher).not.toBeChecked();
  await teacher.check();

  await page.getByRole("button", { name: "保存到这节课" }).click();
  await expect(page.getByRole("main").getByText(/已写入数学 .+的课前计划/)).toBeVisible();
  await page.getByRole("link", { name: "看家长端效果" }).click();
  await expect(page.getByRole("heading", { name: "函数的奇偶性", level: 1 })).toBeVisible();
  await expect(page.getByText("林老师")).toBeVisible();
  await expect(page.getByRole("heading", { name: "课前计划" })).toBeVisible();
  await expect(page.getByText("带上数学教材")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("region", { name: "老师最近布置" })).toContainText("带上数学教材");
});

test("同一时间段重复排课时先提醒冲突", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin/lessons/new");
  await page.getByRole("radio", { name: "物理" }).click();
  await page.getByLabel("日期").fill(todayInBeijing());
  await page.getByLabel("开始").fill("09:30");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "冲突" })).toBeVisible();
  await page.getByRole("button", { name: "仍然保存" }).click();
  await expect(page).toHaveURL(/\/admin\/lessons\/\d+\?saved=1/);
});

test.describe("手机底部导航", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("家长端底部四个入口可以切换", async ({ page }) => {
    await page.goto(SHARE_PATH);
    const nav = page.getByRole("navigation", { name: "主导航" });
    await expect(nav.getByRole("link", { name: "今天" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("link", { name: "科目" }).click();
    await expect(page.getByRole("heading", { name: "科目", level: 1 })).toBeVisible();
    await expect(nav.getByRole("link", { name: "科目" })).toHaveAttribute("aria-current", "page");

    await nav.getByRole("link", { name: "资料" }).click();
    await expect(page.getByRole("heading", { name: "资料", level: 1 })).toBeVisible();
  });

  test("管理端底部快捷入口可以进入上传页和更多栏目", async ({ page }) => {
    await loginAdmin(page);
    const nav = page.getByRole("navigation", { name: "管理快捷导航" });

    await nav.getByRole("link", { name: "上传" }).click();
    await expect(page).toHaveURL(/\/admin\/upload/);
    await expect(page.getByRole("heading", { name: "上传资料" })).toBeVisible();

    await nav.getByRole("link", { name: "更多" }).click();
    await expect(page).toHaveURL(/\/admin\/more/);
    await expect(page.getByRole("heading", { name: "更多" })).toBeVisible();
    await page.getByRole("link", { name: /科目与老师/ }).click();
    await expect(page).toHaveURL(/\/admin\/subjects/);
  });
});

test("MCP 接口用令牌上传文件，并在确认后写入课程", async ({ page, request }) => {
  const headers = { Authorization: "Bearer e2e-mcp-token-0123456789abcdef0123456789" };

  const bundle = await request.get("/banxuexing-mcp.mjs");
  expect(bundle.ok()).toBe(true);
  expect((await bundle.body()).byteLength).toBeGreaterThan(100_000);

  expect((await request.get("/api/mcp/context")).status()).toBe(401);

  const context = await request.get("/api/mcp/context", { headers });
  expect(context.ok()).toBe(true);
  const subjects = (await context.json()).data.subjects as { name: string }[];
  expect(subjects.some((subject) => subject.name === "数学")).toBe(true);

  const created = await request.post("/api/mcp/material-sets", {
    headers: { ...headers, "content-type": "application/json" },
    data: { subject: "数学", category: "textbook", title: "MCP 上传测试" },
  });
  expect(created.ok()).toBe(true);
  const setId = (await created.json()).data.id as number;

  const upload = await request.post(`/api/mcp/uploads?setId=${setId}`, {
    headers: {
      ...headers,
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent("MCP 照片.png"),
      "x-file-size": String(PNG_A.length),
    },
    data: PNG_A,
  });
  expect(upload.ok()).toBe(true);
  expect((await upload.json()).data.duplicate).toBe(false);

  const duplicate = await request.post(`/api/mcp/uploads?setId=${setId}`, {
    headers: {
      ...headers,
      "content-type": "application/octet-stream",
      "x-file-name": encodeURIComponent("MCP 照片.png"),
      "x-file-size": String(PNG_A.length),
    },
    data: PNG_A,
  });
  expect((await duplicate.json()).data.duplicate).toBe(true);

  const unconfirmed = await request.post("/api/mcp/lessons", {
    headers: { ...headers, "content-type": "application/json" },
    data: {
      slots: [{ subject: "数学", date: "2030-01-08", startTime: "09:00", endTime: "10:30" }],
      confirm: false,
    },
  });
  expect(unconfirmed.status()).toBe(400);

  const lesson = await request.post("/api/mcp/lessons", {
    headers: { ...headers, "content-type": "application/json" },
    data: {
      slots: [{ subject: "数学", date: "2030-01-08", startTime: "09:00", endTime: "10:30" }],
      confirm: true,
    },
  });
  expect(lesson.ok()).toBe(true);
  const lessonResult = (await lesson.json()).data;
  expect(lessonResult.created).toBe(1);
  const lessonId = lessonResult.ids[0] as number;

  const conflict = await request.post("/api/mcp/lessons", {
    headers: { ...headers, "content-type": "application/json" },
    data: {
      slots: [{ subject: "数学", date: "2030-01-08", startTime: "09:30", endTime: "10:30" }],
      confirm: true,
    },
  });
  expect(conflict.status()).toBe(409);

  const overlap = await request.post("/api/mcp/lessons", {
    headers: { ...headers, "content-type": "application/json" },
    data: {
      slots: [{ subject: "数学", date: "2030-01-08", startTime: "09:30", endTime: "10:30" }],
      confirm: true,
      allowOverlap: true,
    },
  });
  expect((await overlap.json()).data.created).toBe(1);

  await page.goto(SHARE_PATH);
  await page.goto(`/materials/${setId}`);
  await expect(page.getByRole("heading", { name: "MCP 上传测试" })).toBeVisible();
  await page.goto(`/lessons/${lessonId}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("数学");
});

test("工作人员可以保存陪伴方案设置，共享链接可下载最新 PDF", async ({ page, request }) => {
  const endpoint = "/api/reports/companion";
  expect((await request.get(endpoint)).status()).toBe(401);

  await loginAdmin(page);
  await page.goto("/admin/settings");
  await page.getByLabel("学情", { exact: true }).fill("E2E 示例学情");
  await page.getByLabel("全年规划", { exact: true }).fill("E2E 示例全年规划");
  await page.getByRole("button", { name: "保存陪伴方案设置" }).click();
  await expect(page.getByText("已保存，下次生成陪伴方案时生效")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("学情", { exact: true })).toHaveValue("E2E 示例学情");
  expect((await page.request.get(endpoint)).status()).toBe(404);

  const fixture = Buffer.from("%PDF-1.4\n% 下载路由测试文件\n%%EOF\n");
  const dir = path.resolve("test-results/e2e-data/reports");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "companion.pdf"), fixture);

  await page.context().clearCookies();
  await page.goto(SHARE_PATH);
  await page.goto("/materials");
  await page.getByRole("link", { name: "学习回顾与方案" }).click();
  const download = page.getByRole("link", { name: "下载存档版 PDF" });
  await expect(download).toHaveAttribute("href", endpoint);
  const result = await page.request.get(endpoint);
  expect(result.status()).toBe(200);
  expect(result.headers()["content-type"]).toBe("application/pdf");
  expect(result.headers()["content-disposition"]).toMatch(/^attachment/);
  expect(result.headers()["cache-control"]).toBe("private, no-store");
  expect(await result.body()).toEqual(fixture);
  expect((await request.get(endpoint)).status()).toBe(401);
});

test.describe("手机微信", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 MicroMessenger/8.0.50",
  });

  test("页面不横向溢出，资料页提示在浏览器打开", async ({ page }) => {
    await page.goto(SHARE_PATH);
    await expect(page.getByRole("heading", { name: "本周课程" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    await page.getByRole("navigation", { name: "主导航" }).getByRole("link", { name: "资料" }).click();
    await page.getByRole("link", { name: /E2E 课本第一章/ }).click();
    await expect(page.getByText("在浏览器打开")).toBeVisible();
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(0);
  });
});

test("官网示例独立，演示预约仅在教务后台处理", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("让每一节课");
  await expect(page.getByText("E2E 课本第一章")).toHaveCount(0);
  await expect(page.locator('img[src="/covers/flight.webp"]')).toHaveJSProperty("naturalWidth", 2060);
  await page.getByRole("button", { name: "学习档案" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "知道了" }).click();
  await page.getByRole("link", { name: "体验一节课" }).click();
  await expect(page).toHaveURL(/#course$/);
  await page.getByRole("button", { name: "教务记录" }).click();
  await page.getByLabel("本节反馈").fill("示例反馈已调整");
  await page.getByRole("button", { name: "确认并预览家庭档案" }).click();
  await expect(page.getByText("示例反馈已调整")).toBeVisible();
  await page.getByRole("button", { name: "随堂练习" }).click();
  await page.getByRole("button", { name: "x = 7" }).click();
  await expect(page.getByText(/答对了/)).toBeVisible();
  await page.getByRole("button", { name: "重置" }).click();
  await expect(page.getByText("示例反馈已调整")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByLabel("机构名称").fill("示例预约机构");
  await page.getByLabel("微信号或联系电话").fill("test_contact");
  await page.getByRole("button", { name: "提交预约" }).click();
  await expect(page.getByText(/已收到预约/)).toBeVisible();
  await page.goto("/admin/requests");
  await expect(page).toHaveURL(/admin\/login/);
  await page.goto(SHARE_PATH);
  await page.goto("/admin/requests");
  await expect(page).toHaveURL(/admin\/login/);
  await loginAdmin(page);
  await page.getByRole("link", { name: /演示预约/ }).click();
  await expect(page.getByText("示例预约机构")).toBeVisible();
  await page.getByRole("button", { name: "标为已联系" }).click();
  await expect(page.getByText("示例预约机构")).toHaveCount(0);
  await page.getByRole("link", { name: "已联系", exact: true }).click();
  await expect(page.getByText("test_contact")).toBeVisible();
  await page.goto("/welcome");
  await page.getByRole("link", { name: "学习档案", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("的学习档案");
  await page.getByRole("link", { name: "教务工作台" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.getByText("分享档案", { exact: true }).click();
  await expect(page.getByText(/持有链接的人可以查看整份档案/)).toBeVisible();
});

test("备课从人工核对到发布、手机自测、撤回和旧链接失效", async ({ page, browser }) => {
  await loginAdmin(page);
  await page.goto("/admin/courseware");
  await page.getByRole("button", { name: "载入数学示例" }).click();
  await page.getByRole("button", { name: "删除第 4 页" }).click();
  await expect(page.getByText("PPTX · 1 / 6")).toBeVisible();
  const save = page.getByRole("button", { name: "确认保存到教务" });
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: /已核对题目/ }).check();
  await page.getByLabel("课件标题").fill("示例 · 等式练习");
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: /已核对题目/ }).check();
  await save.click();
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
  const api = await page.getByRole("link", { name: "下载 PPTX" }).getAttribute("href");
  const file = await page.request.get(api!);
  expect(file.status()).toBe(200);
  expect((await file.body()).subarray(0, 2).toString()).toBe("PK");
  const viewer = await browser.newPage({ viewport: { width: 375, height: 760 } });
  try {
    expect((await viewer.request.get(api!)).status()).toBe(401);
    await viewer.goto(SHARE_PATH);
    expect((await viewer.request.get(api!)).status()).toBe(404);
    await page.getByRole("button", { name: "发布到学习档案" }).click();
    await page.getByRole("button", { name: "确认发布" }).click();
    await expect(page.getByText("查看发布效果", { exact: false })).toBeVisible();
    await viewer.goto("/materials");
    await viewer.getByRole("button", { name: "讲解与自测" }).click();
    await viewer.getByRole("link", { name: /示例 · 等式练习/ }).click();
    await expect(viewer.getByText("换成负系数")).toHaveCount(0);
    await expect(viewer.getByText("学生原答")).toBeHidden();
    await expect(viewer.getByText(/得到 x = 7/)).toBeHidden();
    await viewer.getByText("查看解析", { exact: true }).first().click();
    await expect(viewer.getByText("学生原答")).toBeVisible();
    await expect(viewer.getByText(/右边没有加 6/)).toBeVisible();
    await viewer.getByText("查看解析", { exact: true }).last().click();
    await expect(viewer.getByText(/得到 x = 7/)).toBeVisible();
    expect(await viewer.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect((await viewer.request.get(api!)).status()).toBe(200);
    await page.getByRole("button", { name: "撤回课件" }).click();
    await page.getByRole("button", { name: "确认撤回" }).click();
    await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
    expect((await viewer.request.get(api!)).status()).toBe(404);
    await viewer.reload();
    await expect(viewer.getByText(/得到 x = 7/)).toHaveCount(0);
  } finally {
    await viewer.close();
  }
});

test("手机备课可以导入外部 AI 草稿并按行排版，替换前先确认", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 });
  await loginAdmin(page);
  await page.goto("/admin/courseware");
  await page.getByText(/使用其他 AI 起草/).click();
  await page.getByLabel("AI 返回的 JSON").fill(JSON.stringify({
    title: "示例 · 运动", pages: [{ heading: "匀加速", body: "初速度 2 m/s，加速度 3 m/s²，4 秒内位移？", answer: "32 m" }],
  }));
  await page.getByRole("button", { name: "导入草稿" }).click();
  await expect(page.getByLabel("课件标题")).toHaveValue("示例 · 运动");
  await expect(page.getByText("PPTX · 1 / 3")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: "准备材料", exact: true }).click();
  await page.getByLabel("讲义、错题或课堂纪要").fill("第一行\n第二行");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "按行排版" }).click();
  await expect(page.getByLabel("正文 2")).toHaveValue("第二行");
});

test("匿名手机实验可以调参和分享，链接不带私人参数", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/welcome?lab=motion&v=2&a=3&t=4&secret=private#tools");
  await page.getByLabel("先预测这段时间内的位移").fill("32");
  await page.getByRole("button", { name: "核对答案" }).click();
  await expect(page.getByText(/解答正确/)).toBeVisible();
  await page.getByText("逐步解析").click();
  await expect(page.getByText(/减半后是 20 m/)).toBeVisible();
  await page.getByRole("slider", { name: "加速度" }).press("ArrowLeft");
  await page.getByRole("button", { name: "分享这道题" }).click();
  const link = await page.getByLabel("复制公开题目链接").inputValue();
  expect(link).toMatch(/welcome\?lab=motion&v=2&a=2.5&t=4#tools$/);
  expect(link).not.toContain("secret");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("授权投递去重，未确认前不写课，会议转写可以带入备课", async ({ page, request }) => {
  const data = { kind: "meeting", body: "物理课后总结：今天讲了匀加速运动。", messageId: "meeting-001" };
  const headers = { Authorization: "Bearer e2e-mcp-token-0123456789abcdef0123456789" };
  expect((await request.post("/api/mcp/inbox", { data })).status()).toBe(401);
  for (const duplicate of [false, true]) {
    const response = await request.post("/api/mcp/inbox", { headers, data });
    expect((await response.json()).data.duplicate).toBe(duplicate);
  }
  await loginAdmin(page);
  const inbox = page.getByRole("banner").getByRole("link", { name: /^待确认箱/ });
  await expect(inbox).toHaveText("1");
  await inbox.click();
  await expect(page.getByText("识别并匹配课程")).toHaveCount(1);
  await page.getByText("选作备课材料").click();
  await expect(page.getByLabel("讲义、错题或课堂纪要")).toHaveValue(data.body);
  await page.goto("/admin/inbox");
  await page.getByText("识别并匹配课程").click();
  await expect(page.getByLabel("老师原文")).toHaveValue(data.body);
  await expect(inbox).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "导入方式" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "返回待确认箱" })).toBeVisible();
  const next = { kind: "wechat", body: "待核对的示例群消息", messageId: "next-001" };
  expect((await request.post("/api/mcp/inbox", { headers, data: next })).ok()).toBe(true);
  await page.getByRole("button", { name: "识别", exact: true }).click();
  await page.getByRole("radio", { name: /新建一节课/ }).check();
  await page.getByLabel("开始").fill("21:00");
  await page.getByLabel("结束").fill("22:00");
  await page.getByRole("button", { name: "保存到这节课" }).click();
  await expect(page.getByRole("heading", { name: "已写入并关联课程" })).toBeVisible();
  const target = page.getByRole("link", { name: "查看关联课程" });
  await expect(target).toHaveAttribute("href", /^\/admin\/lessons\/\d+$/);
  await page.getByRole("link", { name: "处理下一条" }).click();
  await expect(page.getByLabel("老师原文")).toHaveValue(next.body);
  const ignoredUrl = page.url();
  await page.goto("/admin/inbox");
  await page.getByRole("button", { name: "忽略", exact: true }).click();
  await page.getByRole("button", { name: "确认忽略" }).click();
  await expect(page.getByText("当前没有待确认材料")).toBeVisible();
  await expect(inbox).toHaveText("");
  await expect(inbox).toHaveAccessibleName("待确认箱");
  await page.goto(ignoredUrl);
  await expect(page.getByRole("heading", { name: "已忽略这条材料" })).toBeVisible();
  await expect(target).toHaveCount(0);
  await page.goto("/admin/import?item=0");
  await expect(page.getByRole("heading", { name: "找不到这条材料" })).toBeVisible();
  await page.goto("/admin/inbox?view=done");
  await expect(page.getByText("查看关联课程")).toBeVisible();
});

test("企微示例隔天识别按发送日期填表，撤回后不再待确认", async ({ page }) => {
  const deliver = (action: "send" | "recall") => execFileSync(process.execPath, [
    "--conditions=react-server", "--import", "tsx", "e2e/wecom-fixture.ts", action,
  ], { env: { NODE_ENV: "test", PATH: process.env.PATH } });
  deliver("send");
  await loginAdmin(page);
  await page.goto("/admin/inbox");
  await page.getByText("识别并匹配课程").click();
  await expect(page.getByLabel("老师原文")).toHaveValue("示例：数学课后总结，复习二次函数。");
  await page.getByRole("button", { name: "识别", exact: true }).click();
  await expect(page.getByLabel("日期")).toHaveValue("2025-01-02");
  deliver("recall");
  await page.reload();
  await expect(page.getByRole("heading", { name: "原消息已撤回" })).toBeVisible();
  await page.goto("/admin/inbox");
  await expect(page.getByText("识别并匹配课程")).toHaveCount(0);
});

test("复测进入原课程、21 天回顾和按需 PDF，撤回后不展示", async ({ page, request }) => {
  await loginAdmin(page);
  await page.goto("/admin/lessons?filter=notes&range=all");
  const lessonLink = page.getByRole("link", { name: /英语/ }).first();
  const id = /lessons\/(\d+)/.exec((await lessonLink.getAttribute("href")) ?? "")?.[1];
  expect(id).toBeTruthy();
  await lessonLink.click();
  await page.getByRole("link", { name: "用这节课备课" }).click();
  await expect(page.getByLabel("讲义、错题或课堂纪要")).not.toHaveValue("");
  await page.getByRole("button", { name: "载入数学示例" }).click();
  await page.getByLabel("课件标题").fill("复测示例课件");
  await page.getByRole("checkbox", { name: /已核对题目/ }).check();
  await page.getByRole("button", { name: "确认保存到教务" }).click();
  await page.getByRole("button", { name: "发布到学习档案" }).click();
  await page.getByRole("button", { name: "确认发布" }).click();
  await page.getByLabel("核对结果").selectOption("no");
  await page.getByLabel("作答情况或下次建议").fill("仍需练习负系数");
  await page.getByLabel(/已核对本人作答/).check();
  await page.getByRole("button", { name: "确认记录复测" }).click();
  await expect(page.getByText("已记录，学习档案已同步。")).toBeVisible();
  const url = page.url();
  await page.goto(`/lessons/${id}`);
  await expect(page.getByText(/仍需练习负系数/)).toBeVisible();
  await page.goto("/materials/review");
  await expect(page.getByText(/仍需练习负系数/)).toBeVisible();
  for (const range of ["recent", "year"]) {
    const endpoint = "/api/reports/study?range=" + range;
    expect((await request.get(endpoint)).status()).toBe(401);
    const pdf = await page.request.get(endpoint);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await writeFile(path.join("test-results", range + ".pdf"), await pdf.body());
  }
  await page.goto(url);
  await page.getByRole("button", { name: "撤回课件" }).click();
  await page.getByRole("button", { name: "确认撤回" }).click();
  await expect(page.getByText("已保存，仅教务可见")).toBeVisible();
  await page.goto("/materials/review");
  await expect(page.getByText(/仍需练习负系数/)).toHaveCount(0);
});
