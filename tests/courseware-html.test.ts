import { createHash } from "node:crypto";
import { Script } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/courseware/[id]/offline/route";
import { isAdmin } from "@/lib/auth";
import { blankPage, exampleDeck } from "@/lib/courseware";
import { playerScript } from "@/lib/courseware-player";
import { getCourseware } from "@/lib/queries";
import { renderOfflineClassroom } from "@/lib/services/courseware-html";

vi.mock("@/lib/auth", () => ({ isAdmin: vi.fn() }));
vi.mock("@/lib/queries", () => ({ getCourseware: vi.fn() }));

describe("OpenMAIC 离线课堂", () => {
  it("讲解、题干和解析按纯文本读取，特殊字符不会结束 JSON 区块", async () => {
    const title = "示例</title><script>1</script>";
    const body = 'a < b & c\n</script><script>alert(1)</script>\u2028<img src="https://example.org/">';
    const question = '<a href="javascript:alert(2)">求解</a>';
    const answer = "<!--</script><iframe></iframe>";
    const html = await renderOfflineClassroom({ title, pages: [
      { ...blankPage, heading: "复习", body },
      { heading: "自测", body: question, answer, wrong: "示例原答", cause: "示例错因" },
    ] });
    expect(html).toContain('<meta name="generator" content="OpenMAIC">');
    expect(html).not.toMatch(/<img\b|<iframe\b|<a\b|示例原答|示例错因/i);
    expect(html.match(/<script\b/gi)).toHaveLength(3);
    expect(html.match(/<\/script>/gi)).toHaveLength(3);
    const raw = html.match(/<script type="application\/json" id="openmaic-classroom">([\s\S]*?)<\/script>/)![1];
    const { stage, scenes } = JSON.parse(raw);
    expect(stage.name).toBe(title);
    expect(scenes).toHaveLength(3);
    expect(scenes[1].content.canvas.script).toBe(body);
    expect(scenes[2].content.questions[0]).toMatchObject({ type: "short_answer", question, answer: [answer] });
  });

  it("安全策略只放行固定播放器，不从课堂内容执行脚本、加载资源或保存答案", async () => {
    const html = await renderOfflineClassroom(exampleDeck);
    const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), match => match[1]);
    expect(scripts).toEqual([playerScript]);
    expect(() => new Script(playerScript)).not.toThrow();
    const digest = createHash("sha256").update(scripts[0]).digest("base64");
    expect(html).toContain(`default-src 'none'; script-src 'sha256-${digest}';`);
    expect(html).toContain("connect-src 'none'");
    expect(html).not.toMatch(/unsafe-eval|<script src=|<link\b|<form\b/i);
    expect(playerScript).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|fetch\(|localStorage|sessionStorage|indexedDB/);
  });

  it("教务可下载 .html 附件，访问者与无效编号均在读取课件前拒绝", async () => {
    const request = (id: string) => GET(new Request("https://example.org"), { params: Promise.resolve({ id }) });
    vi.mocked(isAdmin).mockResolvedValueOnce(false).mockResolvedValue(true);
    expect((await request("1")).status).toBe(403);
    expect((await request("1.0")).status).toBe(404);
    expect(getCourseware).not.toHaveBeenCalled();
    expect((await request("2")).status).toBe(404);
    vi.mocked(getCourseware).mockReturnValueOnce({
      id: 1, deck: exampleDeck, lessonId: 0, published: false, jobId: "internal-job-id",
    });
    const response = await request("1");
    expect(getCourseware).toHaveBeenLastCalledWith(1, true);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;.*\.html$/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const html = await response.text();
    expect(html).toContain(exampleDeck.title);
    expect(html).not.toContain("internal-job-id");
  });
});
