import { describe, afterEach, it, expect, vi } from "vitest";
import {
  accessSchema,
  assignmentSchema,
  variantSchema,
  examSchema,
  parseCoordinates,
  sampleNotes,
  studentPaper,
  vectorFocus,
  cleanStudyText,
} from "@/lib/exam";
import { buildVectorExam, vectorVariant } from "@/lib/exam-build";
import { formulaError, renderFormula } from "@/lib/exam-math";
import { examCapabilities, generateExamDraft, generateQuestionVariant } from "@/lib/services/exam-ai";

const sample = buildVectorExam(1228, "提高", ["模长", "共线", "中点与定比分点"]);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("专项卷", () => {
  it("自动清理粘贴反馈中的称呼、电话和邮件，保留日期及教学内容", () => {
    const text = cleanStudyText(
      "课上课情况：小示\n12月28日 甲老师：小示复习模长 13800000000 noreply@example.invalid",
      ["甲老师"],
    );
    expect(text).not.toMatch(/小示|甲老师|138|@/);
    expect(text).toContain("12月28日");
    expect(text).toContain("复习模长");
  });
  it("分清中点、三等分点及指定的内分比例", () => {
    for (const condition of ["AP=2PB", "AP:PB=2:1", "AP=2/3 AB"]) {
      expect(parseCoordinates("A(0,0) B(6,3) " + condition)).toMatchObject({
        mode: "division",
        parts: 3,
        step: 2,
      });
    }
    expect(parseCoordinates("A(0,0) B(6,3) 三等分点")).toMatchObject({ parts: 3, step: 1 });
    expect(parseCoordinates("A(0,0) B(6,3) AP=4/3 AB")).toBeNull();
  });
  it("仅发布题目时从返回体剔除答案和解析", () => {
    expect(studentPaper(sample, "private")).toBeNull();
    const student = studentPaper(sample, "questions")!;
    for (const q of student.questions) {
      expect(q).not.toHaveProperty("answer");
      expect(q).not.toHaveProperty("solution");
    }
    expect(studentPaper(sample, "solutions")?.questions[0].solution).toBeTruthy();
    expect(accessSchema.safeParse("admin").success).toBe(false);
  });
  it("拒绝错误总分、题干重复、选项重复及缺失答案", () => {
    const bad = structuredClone(sample);
    bad.questions[0].points = 6;
    bad.questions[0].stem = bad.questions[1].stem;
    bad.questions[0].answer = "AB";
    bad.questions[0].options[0] = bad.questions[0].options[1];
    expect(examSchema.safeParse(bad).error?.issues.length).toBeGreaterThanOrEqual(4);
  });
  it("渲染公式并限制危险控制序列和不完整公式", () => {
    expect(formulaError(sample)).toBeUndefined();
    expect(renderFormula("\\href{https://example.invalid}{x}")).toBeNull();
    const bad = structuredClone(sample);
    bad.questions[7].stem = "求 $x";
    expect(formulaError(bad)).toContain("第 8 题");
  });
  it("识别坐标与考点，避免猜测第三个点或小数", () => {
    expect(parseCoordinates("求 A（-1，4）、B(0, 1) 的中点")).toEqual({ a: [-1, 4], b: [0, 1], mode: "division" });
    expect(parseCoordinates("A(1.5,1) B(2,2)")).toBeNull();
    expect(parseCoordinates("(0,1)(1,2)(2,3)")).toBeNull();
    expect(vectorFocus(sampleNotes)).toContain("模长");
  });
  it("仅在明确授权后发送，并区分图片和文字输入", () => {
    const base = { source: "示例", mode: "guided", level: "基础", confirm: true };
    expect(assignmentSchema.safeParse({ ...base, confirm: false }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...base, image: "data:image/jpeg;base64,AAAA" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...base, mode: "vision" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...base, mode: "vision", image: "https://example.invalid" }).success).toBe(
      false,
    );
  });
  it("教师要求只附在各科整卷请求里，限制长度并要求授权", async () => {
    const input = { source: "示例向量课", level: "基础", mode: "ai", confirm: true, emphasis: "多考易混概念" };
    expect(assignmentSchema.safeParse({ ...input, mode: "guided" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...input, mode: "explain" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...input, emphasis: "字".repeat(241) }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...input, confirm: false }).success).toBe(false);
    vi.stubEnv("EXAM_AI_MODEL", "model-a");
    vi.stubEnv("EXAM_AI_BASE_URL", "https://provider.invalid/v1");
    vi.stubEnv("EXAM_AI_API_KEY", "example-value");
    const request = vi.fn(async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body.messages.at(-1).content).toMatch(/多考易混概念[\s\S]*示例向量课/);
      return Response.json({ choices: [{ message: { content: JSON.stringify(sample) } }] });
    });
    vi.stubGlobal("fetch", request);
    const result = await generateExamDraft(assignmentSchema.parse(input));
    expect(result).toMatchObject({ kind: "paper", paper: { engine: "ai", level: "基础" } });
    expect(request).toHaveBeenCalledOnce();
  });
  it("单题变式由服务端确定分值、题型并校验解析", async () => {
    const input = { source: "示例考点与原题", level: "提高", kind: "choice", confirm: true };
    expect(variantSchema.safeParse({ ...input, confirm: false }).success).toBe(false);
    expect(variantSchema.safeParse({ ...input, source: "字".repeat(1025) }).success).toBe(false);
    expect(variantSchema.safeParse({ ...input, kind: "unknown" }).success).toBe(false);
    vi.stubEnv("EXAM_AI_MODEL", "model-a");
    vi.stubEnv("EXAM_AI_BASE_URL", "https://provider.invalid/v1");
    vi.stubEnv("EXAM_AI_API_KEY", "example-value");
    const raw = { ...sample.questions[0], kind: "long", points: 99 };
    const request = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: JSON.stringify(raw) } }] }),
    );
    vi.stubGlobal("fetch", request);
    const item = await generateQuestionVariant(variantSchema.parse(input));
    expect(item).toMatchObject({ kind: "choice", points: 5 });
    raw.solution = "$x";
    await expect(generateQuestionVariant(variantSchema.parse(input))).rejects.toThrow("formula");
  });
  it("本地变式覆盖每个题位，保留专题、题型与分数", () => {
    for (const level of ["基础", "提高"] as const) {
      const paper = buildVectorExam(27, level, ["中点与定比分点", "共线", "平行四边形"]);
      for (const [i, original] of paper.questions.entries()) {
        const variant = vectorVariant(paper, i, 113);
        expect(variant).toMatchObject({ topic: original.topic, kind: original.kind, points: original.points });
        expect(variant!.stem).not.toEqual(original.stem);
        expect(paper.questions[i]).toBe(original);
      }
      expect(vectorVariant({ ...paper, engine: "ai" }, 0, 12)).toBeUndefined();
      expect(vectorVariant(paper, 16, 12)).toBeUndefined();
    }
  });
  it("按模型返回的课内重点组卷，模型服务只由服务端指定", async () => {
    vi.stubEnv("EXAM_AI_MODEL", "model-a");
    vi.stubEnv("EXAM_AI_BASE_URL", "https://provider.invalid/v1");
    vi.stubEnv("EXAM_AI_API_KEY", "example-value");
    const request = vi.fn(async () =>
      Response.json({ choices: [{ message: { content: JSON.stringify({ focus: ["模长"], reason: "示例" }) } }] }),
    );
    vi.stubGlobal("fetch", request);
    const draft = await generateExamDraft({ source: "示例向量课", level: "基础", mode: "guided", confirm: true });
    expect(examCapabilities().host).toBe("provider.invalid");
    expect(request).toHaveBeenCalledWith(
      "https://provider.invalid/v1/chat/completions",
      expect.objectContaining({ redirect: "error" }),
    );
    expect(draft).toMatchObject({ kind: "paper", paper: { engine: "guided", level: "基础" } });
  });
  it("未配视觉模型时图片不会发给文字接口", async () => {
    vi.stubEnv("EXAM_VISION_MODEL", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await expect(
      generateExamDraft({
        source: "示例",
        level: "基础",
        mode: "vision",
        image: "data:image/jpeg;base64,AA==",
        confirm: true,
      }),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
