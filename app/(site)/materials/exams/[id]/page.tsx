import { notFound } from "next/navigation";
import { PaperReader } from "@/components/exams/paper";
import { ReturnLink } from "@/components/site/reading-flow";
import { requireViewer } from "@/lib/auth";
import { getExam } from "@/lib/queries";

export const metadata = { title: "专项练习" };
export default async function Page({ params }: PageProps<"/materials/exams/[id]">) {
  await requireViewer();
  const row = getExam(Number((await params).id));
  if (!row) notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <ReturnLink href="/materials" label="全部资料" />
      <h1 className="sr-only">{row.paper.title}</h1>
      <PaperReader paper={row.paper} />
    </div>
  );
}
