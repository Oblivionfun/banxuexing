import { afterEach, expect, it, vi } from "vitest";
import { draftCourseware } from "@/lib/ai";
import { exampleDeck } from "@/lib/courseware";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("通过兼容模型的结构化响应生成待审核草稿（模拟 HTTP）", async () => {
  vi.stubEnv("AI_MODEL", "example");
  vi.stubEnv("AI_BASE_URL", "https://example.org/v1");
  vi.stubEnv("AI_API_KEY", "example");
  const mock = vi.fn().mockResolvedValueOnce(Response.json({
    id: "test", object: "chat.completion", created: 1, model: "example",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(exampleDeck) } }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  }));
  vi.stubGlobal("fetch", mock);
  expect(await draftCourseware("本周复习等式")).toEqual(exampleDeck);
  expect(mock.mock.calls[0][1].body).toContain("本周复习等式");
});
