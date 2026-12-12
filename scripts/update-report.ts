import { mkdirSync, mkdtempSync, openSync, readSync, closeSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { lessonStatusLabel } from "@/lib/labels";
import { getCompanionReportSource } from "@/lib/queries";
import { companionReportPath } from "@/lib/services/companion-report";
import { formatDateTime } from "@/lib/time";

type ReportSource = ReturnType<typeof getCompanionReportSource>;

function highlightLessons(source: ReportSource, runDir: string) {
  const recent = source.lessons.filter((lesson) => lesson.status === "done").slice(-10).reverse();
  const fallback = recent.slice(0, 3).map(({ id }) => id);
  const codex = process.env.REPORT_CODEX_BIN;
  if (!codex || !recent.length) return fallback;

  const schemaPath = path.join(runDir, "selection-schema.json");
  const outputPath = path.join(runDir, "selection.json");
  writeFileSync(schemaPath, JSON.stringify({
    type: "object",
    properties: { lessonIds: { type: "array", items: { type: "integer" } } },
    required: ["lessonIds"],
    additionalProperties: false,
  }));
  const candidates = recent.map((lesson) => ({
    id: lesson.id,
    hasTopic: Boolean(lesson.topic.trim()),
    hasNotes: Boolean(lesson.summaryMd.trim()),
    hasAssignment: Boolean(lesson.homework.trim() || lesson.prep.trim()),
  }));
  const prompt = [
    "为家长从按时间倒序的近期课程中选最多 3 个值得复盘的课程 ID。优先考虑有纪要和作业的近期课程。",
    "只返回 lessonIds。不执行命令，不读文件，不写摘要。",
    JSON.stringify(candidates),
  ].join("\n");
  const result = spawnSync(codex, [
    "-a", "never", "exec", "--sandbox", "read-only", "--skip-git-repo-check",
    "--ignore-user-config", "--ephemeral", "--output-schema", schemaPath, "-o", outputPath, "-",
  ], {
    cwd: runDir,
    input: prompt,
    encoding: "utf8",
    timeout: 150_000,
    killSignal: "SIGKILL",
  });
  if (result.status === 0) {
    try {
      const fd = openSync(outputPath, "r");
      const buffer = Buffer.alloc(4096);
      try {
        const length = readSync(fd, buffer, 0, buffer.length, 0);
        const ids: unknown = JSON.parse(buffer.toString("utf8", 0, length)).lessonIds;
        const allowed = new Set(recent.map(({ id }) => id));
        if (Array.isArray(ids) && ids.length > 0 && ids.length <= 3
          && new Set(ids).size === ids.length && ids.every((id) => allowed.has(id))) {
          return ids as number[];
        }
      } finally {
        closeSync(fd);
      }
    } catch {
      // Codex 输出缺失或无效时，仍按已确认的课程记录生成 PDF。
    }
  }
  console.warn("[report] Codex 未返回有效课程，使用最近课程。");
  return fallback;
}

function render(source: ReportSource, highlights: number[], output: string) {
  const payload = {
    ...source,
    highlights,
    generatedAt: formatDateTime(new Date()),
    lessons: source.lessons.map((lesson) => ({ ...lesson, statusLabel: lessonStatusLabel(lesson.status) })),
  };
  const result = spawnSync(process.env.REPORT_PYTHON || "python3", [
    path.resolve("scripts/render-report.py"), output,
  ], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    timeout: 120_000,
    killSignal: "SIGKILL",
  });
  if (result.status !== 0) throw new Error(result.error?.message || result.stderr?.trim() || "PDF 渲染失败");

  const fd = openSync(output, "r");
  try {
    const header = Buffer.alloc(5);
    if (readSync(fd, header, 0, header.length, 0) !== header.length || header.toString() !== "%PDF-") {
      throw new Error("渲染器未生成有效 PDF");
    }
  } finally {
    closeSync(fd);
  }
}

function update() {
  const target = companionReportPath();
  const dir = path.dirname(target);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const runDir = mkdtempSync(path.join(dir, ".generation-"));
  const output = path.join(runDir, "report.pdf");

  try {
    let source = getCompanionReportSource();
    render(source, highlightLessons(source, runDir), output);
    const latest = getCompanionReportSource();
    if (JSON.stringify(latest) !== JSON.stringify(source)) {
      source = latest;
      render(source, [], output);
      if (JSON.stringify(getCompanionReportSource()) !== JSON.stringify(source)) {
        throw new Error("生成期间学习档案连续更新，已保留原版，请重试");
      }
    }
    renameSync(output, target);
    console.log("[report] 陪伴方案 PDF 已更新。");
  } finally {
    rmSync(runDir, { recursive: true, force: true });
  }
}

try {
  update();
} catch (error) {
  console.error("[report]", error instanceof Error ? error.message : "更新失败");
  process.exitCode = 1;
}
