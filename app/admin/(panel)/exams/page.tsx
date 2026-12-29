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
import { ExamStudio } from "./studio";

export const metadata = { title: "AI 出题" };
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
        savedCount={saved.length}
        initial={initial}
        chosen={initial ? chosen : []}
      >
        {saved.length === 0 && <p className="py-8 text-center text-sm text-ink-2">还没有保存的试卷。生成后核对并保存，就能在这里找到。</p>}
        <ul className="divide-y divide-rule">
          {saved.map((row) => (
            <li key={row.id}>
              <Link className="flex items-center gap-3 py-4 hover:text-brand" href={"/admin/exams/" + row.id}>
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
      </ExamStudio>
    </>
  );
}
