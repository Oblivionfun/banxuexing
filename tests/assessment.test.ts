import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  arrangeFollowUp,
  finishFollowUp,
  registerAssessment,
  requestStudyBrief,
} from "@/app/admin/insight-actions";
import { requireAdmin } from "@/lib/auth";
import { getDb, getSqlite, STUDENT_ID } from "@/lib/db";
import { groupEntries, groupSources, materialSets, lessons, students, assessments } from "@/lib/db/schema";
import {
  getAssessment,
  getFollowUp,
  listExamAttempts,
  listFollowUps,
  listSubjects,
  listActivity,
} from "@/lib/queries";
import { buildVectorExam } from "@/lib/exam-build";
import { saveExam } from "@/lib/services/exam";
import { assessmentSource } from "@/lib/services/assessments";
import { insightData } from "@/lib/services/insights";
import { examCapabilities } from "@/lib/services/teaching-model";

vi.mock("@/lib/auth", () => ({ requireAdmin: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const dir = mkdtempSync(join(tmpdir(), "bxx-learning-"));
const date = "2025-11-14";
let subjectId: number;
beforeAll(() => {
  vi.stubEnv("DATA_DIR", dir);
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("BXX_OCR_MODE", "sample");
  expect(getSqlite().name).toBe(join(dir, "db/app.db"));
  subjectId = listSubjects().find((s) => s.slug === "math")!.id;
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => {
  getSqlite().close();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});
it("读写操作均先验证管理权限，未确认、超出范围或缺分的记录不能入库", async () => {
  for (const action of [arrangeFollowUp, finishFollowUp, registerAssessment, requestStudyBrief]) {
    vi.mocked(requireAdmin).mockRejectedValueOnce(new Error("未登录"));
    await expect(action({})).rejects.toThrow("未登录");
  }
  const base = {
    kind: "school",
    date,
    subjectId,
    title: "示例",
    note: "",
    earned: 94,
    possible: 100,
    confirm: true,
  };
  for (const change of [
    { confirm: false },
    { earned: 101 },
    { possible: 0 },
    { date: "2999-10-01" },
    { id: 1 },
    { subjectId: 99999 },
    { earned: null },
    { studentId: 7 },
  ]) {
    expect(await registerAssessment({ ...base, ...change })).toHaveProperty("error");
  }
  expect(insightData({ end: date, days: 21, subjectId }).assessments).toHaveLength(0);
});

it("校内成绩不能重复登记，分科和依据校验，过期页面不能覆盖成绩或关闭跟进", async () => {
  const entry = {
    kind: "school",
    date,
    subjectId,
    title: "示例月测",
    note: "仅教务备注",
    earned: 92,
    possible: 120,
    confirm: true,
  };
  const created = await registerAssessment(entry);
  if (!created.id) throw Error(created.error);
  const id = created.id;
  expect(await registerAssessment(entry)).toHaveProperty("error");
  const correction = { ...entry, id, revision: 1, earned: 95 };
  expect(await registerAssessment(correction)).toEqual({ id });
  expect(await registerAssessment({ ...correction, earned: 10 })).toHaveProperty("error");
  expect(getAssessment(id)).toMatchObject({ earned: 95, revision: 2 });
  const data = {
    subjectId,
    source: "A" + id,
    observation: "仅教务观察",
    action: "查明具体失分步骤",
    owner: "示例教务",
    due: date,
    confirm: true,
  };
  for (const change of [
    { subjectId: subjectId + 1 },
    { source: "L98765" },
    { source: "https://example.invalid" },
    { confirm: false },
    { due: "2025-02-29" },
    { owner: " " },
  ]) {
    expect(await arrangeFollowUp({ ...data, ...change })).toHaveProperty("error");
  }
  const follow = await arrangeFollowUp(data);
  if (!follow.id) throw Error(follow.error);
  expect(await arrangeFollowUp(data)).toHaveProperty("error");
  expect(await registerAssessment({ ...correction, revision: 2, subjectId: subjectId + 1 })).toHaveProperty(
    "error",
  );
  const changed = { ...data, id: follow.id, revision: 1, owner: "示例乙" };
  expect(await arrangeFollowUp(changed)).toMatchObject({ id: follow.id });
  const closed = { id: follow.id, revision: 2, confirm: true, outcome: "已独立完成，待验证迁移" };
  for (const change of [{ revision: 1 }, { confirm: false }, { outcome: "   " }]) {
    expect(await finishFollowUp({ ...closed, ...change })).toHaveProperty("error");
  }
  expect(await finishFollowUp(closed)).toEqual({ id: follow.id });
  expect(await finishFollowUp(closed)).toHaveProperty("error");
  expect(await arrangeFollowUp({ ...changed, revision: 3 })).toHaveProperty("error");
  expect(getFollowUp(follow.id)?.closedOn).toBeTruthy();
  expect(listFollowUps(subjectId)).toHaveLength(1);
  expect(listFollowUps(subjectId + 1)).toHaveLength(0);
  expect(JSON.stringify(listActivity())).not.toMatch(/示例乙|仅教务|具体失分|已独立完成/);
});

it("同卷复练以服务端单题满分计算，只将失分题和考点送入再练", async () => {
  const paper = buildVectorExam(1228, "提高", ["模长"]);
  const examId = saveExam(paper);
  const scores = paper.questions.map((q) => q.points);
  const input = {
    kind: "exam",
    examId,
    date,
    subjectId,
    scores: [0, ...scores.slice(1)],
    note: "内部描述",
    confirm: true,
  };
  for (const change of [
    { examId: 9000 },
    { subjectId: subjectId + 1 },
    { scores: [0] },
    { scores: [6, ...scores.slice(1)] },
    { scores: [null, ...scores.slice(1)] },
    { earned: 100 },
  ]) {
    expect(await registerAssessment({ ...input, ...change })).toHaveProperty("error");
  }
  const saved = await registerAssessment(input);
  if (!saved.id) throw Error(saved.error);
  expect(getAssessment(saved.id)).toMatchObject({ earned: 95, possible: 100 });
  expect(await registerAssessment(input)).toHaveProperty("error");
  const source = assessmentSource(saved.id);
  expect(source?.text).toContain(paper.questions[0].stem);
  expect(source?.text).not.toContain(paper.questions[1].stem);
  expect(source?.text).not.toMatch(/内部描述|95 分|参考第 2 题/);
  expect(source?.focus?.length).toBeGreaterThan(0);
  expect(source?.text).not.toContain(paper.questions[0].solution);
  const improved = await registerAssessment({ ...input, scores });
  expect(assessmentSource(improved.id!)).toBeUndefined();
  expect(listExamAttempts(examId).map((a) => a.earned)).toEqual([100, 95]);
  expect(insightData({ end: date, days: 7, subjectId }).snapshot).toMatchObject({ regained: 1, pending: 0 });
});

it("按发生日收录历史反馈，跳过其他档案、已撤销内容、未上课和回收站", () => {
  const db = getDb();
  const base = {
    studentId: STUDENT_ID,
    subjectId,
    date,
    startTime: "12:00",
    endTime: "13:00",
    status: "done" as const,
    topic: "示例模长课",
  };
  db.insert(students).values({ id: 8, name: "示例其他档案" }).run();
  db.insert(lessons)
    .values([
      base,
      { ...base, status: "planned" },
      { ...base, status: "cancelled" },
      { ...base, deletedAt: new Date() },
      { ...base, studentId: 8 },
    ])
    .run();
  db.insert(assessments).values({ subjectId, date, studentId: 8, title: "其他档案的测评" }).run();
  db.insert(materialSets)
    .values({
      studentId: STUDENT_ID,
      subjectId,
      category: "notes",
      title: date + " · 复习定比分点",
      note: "示例同学核实等分过程",
    })
    .run();
  const { id: sourceId } = db
    .insert(groupSources)
    .values({ messageId: "synthetic", original: "未授权的群原文" })
    .returning()
    .get();
  const item = { subject: "数学", day: date, kind: "feedback", sourceId, text: "示例反馈，仅测试" };
  db.insert(groupEntries)
    .values([
      item,
      { ...item, kind: "assignment", text: "示例作业" },
      { ...item, cancelledBy: 1, text: "撤销了的作业" },
    ])
    .run();
  const { snapshot, excerpts } = insightData({ end: date, days: 7, subjectId });
  expect(snapshot.taught).toHaveLength(1);
  expect(snapshot.missing).toHaveLength(1);
  expect(snapshot.rows.filter((r) => r.key.startsWith("G"))).toHaveLength(2);
  expect(snapshot.rows.find((r) => r.kind === "笔记")).toMatchObject({ date, title: "复习定比分点" });
  expect(JSON.stringify(snapshot)).not.toMatch(/未授权的群原文|撤销了的作业|其他档案的测评/);
  expect(JSON.stringify(excerpts)).not.toMatch(/示例同学|仅教务备注|内部描述|示例作业|未授权的群原文/);
});

function briefTestData() {
  const scope = { end: "2024-12-30", days: 7, subjectId };
  getDb()
    .insert(assessments)
    .values({
      studentId: STUDENT_ID,
      subjectId,
      date: scope.end,
      title: "示例校内测评",
      earned: 85,
      note: "仅教务备注",
    })
    .run();
  getDb()
    .insert(materialSets)
    .values({
      studentId: STUDENT_ID,
      subjectId,
      category: "notes",
      title: scope.end + " · 示例模长课",
      note: "未勾选的示例反馈",
    })
    .run();
  const { excerpts } = insightData(scope);
  return { scope, excerpts, record: excerpts.find((r) => r.type === "校内考试")! };
}
it("教学模型配置按组选择，超量、重复、未授权和篡改预览都不发给模型", async () => {
  const { scope, excerpts, record } = briefTestData();
  const payload = { selected: [record], scope, goal: "本期变化", confirm: true };
  vi.stubEnv("EXAM_AI_BASE_URL", "https://provider.invalid/v1");
  vi.stubEnv("EXAM_AI_MODEL", "example-teacher");
  vi.stubEnv("AIHUBMIX_API_KEY", "example-fallback");
  vi.stubEnv("EXAM_AI_API_KEY", "");
  expect(examCapabilities().model).toEqual("");
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  expect(await requestStudyBrief(payload)).toHaveProperty("error");
  vi.stubEnv("EXAM_AI_API_KEY", "example-only");
  for (const change of [
    { confirm: false },
    { selected: [] },
    { selected: [record, record] },
    { selected: [{ ...record, text: "替换内容" }] },
    { selected: excerpts.slice(0, 1), scope: { ...scope, subjectId: subjectId + 1 } },
    { selected: Array(13).fill(record) },
  ]) {
    expect(await requestStudyBrief({ ...payload, ...change })).toHaveProperty("error");
  }
  expect(request).not.toHaveBeenCalled();
});

it("两轮教研仅按选择调用只读工具，引用服务端原文，模型没有写权限", async () => {
  vi.stubEnv("EXAM_AI_BASE_URL", "https://provider.invalid/v1");
  vi.stubEnv("EXAM_AI_API_KEY", "example-only");
  vi.stubEnv("EXAM_AI_MODEL", "example-teacher");
  const { scope, record } = briefTestData();
  const n = listFollowUps().length;
  const q = "学生能否独立完成同类变式？";
  const fake = (content: unknown) =>
    Response.json({
      choices: [{ message: { role: "assistant", content: JSON.stringify(content) }, finish_reason: "stop" }],
    });
  const request = vi
    .fn()
    .mockImplementationOnce(async () =>
      Response.json({
        choices: [
          {
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "call1",
                  type: "function",
                  function: { name: "readEvidence", arguments: JSON.stringify({ refs: [1] }) },
                },
              ],
            },
            finish_reason: "tool_calls",
          },
        ],
      }),
    )
    .mockImplementationOnce(async () => fake({ findings: [{ ref: 1, question: q }] }))
    .mockImplementationOnce(async () =>
      fake({ plans: [{ ref: 1, action: "安排一次独立练习", check: "不看笔记说明过程", quote: "杜撰记录" }] }),
    );
  vi.stubGlobal("fetch", request);
  const response = await requestStudyBrief({ selected: [record], scope, goal: "本期变化", confirm: true });
  expect(response).toMatchObject({ plans: [{ key: record.key, quote: record.text, question: q }] });
  expect(request).toHaveBeenCalledTimes(3);
  const prompts = request.mock.calls.map((c) => JSON.parse(c[1].body));
  expect(prompts[0].tools.map((t: { function: { name: string } }) => t.function.name)).toEqual(["readEvidence"]);
  expect(prompts[1].messages.some((m: { role: string }) => m.role === "tool")).toBe(true);
  expect(JSON.stringify(prompts)).not.toMatch(
    /示例同学|示例模长课|复习定比分点|仅教务|内部描述|未授权的群原文|示例教务|示例反馈/,
  );
  expect(listFollowUps()).toHaveLength(n);
});
