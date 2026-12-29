import Link from "next/link";
import { notFound } from "next/navigation";
import { assessmentSource } from "@/lib/services/assessments";
import { ChevronRight } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { listExams } from "@/lib/queries";
import { accessNames } from "@/lib/exam";
import { formatDateTime } from "@/lib/time";
import { collectSources, examCatalog } from "@/lib/services/exam";
import { examCapabilities } from "@/lib/services/exam-ai";
import { PageHeader } from "@/components/admin/page-header";
import { ExamStudio } from "./studio";

export const metadata = { title: "AI 备考" };
export default async function Page({ searchParams }: PageProps<"/admin/exams">) {
  await requireAdmin();
  const { sets, attempt, records } = await searchParams;
  const practice = typeof attempt === "string" ? assessmentSource(Number(attempt)) : undefined;
  if (attempt !== undefined && !practice) notFound();
  const catalog = examCatalog();
  const chosen = practice
    ? []
    : typeof records === "string"
      ? Array.from(
          new Set(
            records
              .split(",")
              .filter((k) => /^[LMG][1-9]\d{0,8}$/.test(k))
              .slice(0, 12),
          ),
        )
      : typeof sets === "string"
        ? Array.from(
            new Set(
              sets
                .split(",")
                .filter((k) => /^[1-9]\d{0,8}$/.test(k))
                .slice(0, 12)
                .map((k) => "M" + k),
            ),
          )
        : [];
  const initial = practice ?? (chosen.length ? collectSources(chosen) : undefined);
  const saved = listExams(true);
  return (
    <>
      <PageHeader
        title="AI 备考"
        description="从日常学习里选材，拆解例题或生成一套可打印的练习。"
        actions={
          <div className="flex flex-wrap items-center gap-x-5 text-sm font-medium text-brand">
            <Link className="inline-flex min-h-11 items-center" href="/admin/history">
              批量补录
            </Link>
            <Link className="inline-flex min-h-11 items-center" href="/welcome/vectors" target="_blank">
              讲座示例 ↗
            </Link>
            <a className="inline-flex min-h-11 items-center" href="#saved">
              已保存 {saved.length} 份 ↓
            </a>
          </div>
        }
      />
      {chosen.length > 0 && !initial && (
        <p role="alert" className="mb-3 text-warning">
          部分资料册已不可用，请重新选材。
        </p>
      )}
      <ExamStudio
        key={practice ? "attempt" + attempt : chosen.join()}
        practice={practice?.vector ? "vector" : practice ? "ai" : undefined}
        catalog={catalog}
        model={examCapabilities()}
        initial={initial}
        chosen={initial ? chosen : []}
      />
      <section id="saved" className="mt-10 scroll-mt-24">
        <h2 className="mb-3 text-lg font-semibold">已保存的专项卷</h2>
        {saved.length === 0 && <p className="text-ink-2">核对后保存的试卷会出现在这里。</p>}
        <ul className="divide-y divide-rule border-t border-rule">
          {saved.map((row) => (
            <li key={row.id}>
              <Link className="flex items-center gap-4 py-4 hover:text-brand" href={"/admin/exams/" + row.id}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium wrap-anywhere">{row.title}</p>
                  <p className="mt-1 text-sm text-ink-2">
                    #{row.id} · {formatDateTime(row.createdAt)}
                  </p>
                </div>
                <span className="text-sm text-ink-2">{accessNames[row.access]}</span>
                <ChevronRight className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
