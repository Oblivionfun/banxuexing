import { execFile } from "node:child_process";
import { isViewer } from "@/lib/auth";
import { contentDisposition } from "@/lib/file-types";
import { lessonStatusLabel } from "@/lib/labels";
import { getCompanionReportSource } from "@/lib/queries";
import { period } from "@/lib/study";
import { formatDateTime, isDateString, todayKey } from "@/lib/time";

let active = 0;
function render(payload: string) {
  return new Promise<Buffer>((resolve, reject) => {
    const child = execFile(/* turbopackIgnore: true */ process.env.REPORT_PYTHON || "python3", ["scripts/render-report.py", "-"], {
      timeout: 60_000, maxBuffer: 24 * 1024 * 1024, encoding: "buffer",
      env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, PYTHONPATH: process.env.PYTHONPATH,
        REPORT_FONT: process.env.REPORT_FONT, REPORT_BOLD_FONT: process.env.REPORT_BOLD_FONT,
        PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" },
    }, (error, output) => {
      if (error || output.subarray(0, 5).toString() !== "%PDF-") reject(new Error("PDF 生成失败"));
      else resolve(output);
    });
    child.stdin?.on("error", () => {}).end(payload);
  });
}

export async function GET(request: Request) {
  if (!(await isViewer())) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const range = params.get("range");
  const end = params.get("end") ?? todayKey();
  if (!["recent", "year"].includes(range ?? "") || !isDateString(end) || end > todayKey() || end < "2000-01-01")
    return new Response("请检查报告范围和截止日期", { status: 400 });
  if (active >= 2) return new Response("正在生成其他报告，请稍后再试。", { status: 429 });
  active++;
  try {
    const recent = range === "recent";
    const source = getCompanionReportSource(recent ? end : undefined);
    const pdf = await render(JSON.stringify({
      ...source, highlights: [], generatedAt: formatDateTime(new Date()),
      window: recent ? period(end).start + " 至 " + end : "",
      lessons: source.lessons.map(lesson => ({ ...lesson, statusLabel: lessonStatusLabel(lesson.status) })),
    }));
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf", "Cache-Control": "private, no-store",
      "Content-Disposition": contentDisposition("attachment", recent ? `21天学习回顾-${end}.pdf` : "全年陪伴方案.pdf"),
    } });
  } catch {
    return new Response("生成暂时失败，请稍后重试或联系教务检查报告环境。", { status: 503 });
  } finally { active--; }
}
