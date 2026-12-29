import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/admin/buttons";
import { PaperReader } from "@/components/exams/paper";
import { publishExam } from "@/app/admin/exam-actions";
import { requireAdmin } from "@/lib/auth";
import { getExam } from "@/lib/queries";
import { accessNames } from "@/lib/exam";
import { Attempts } from "./attempts";

export const metadata = { title: "专项卷详情" };
const actions = { private: "撤回试卷", questions: "仅发布试题", solutions: "发布试题与解析" };
export default async function Page({ params }: PageProps<"/admin/exams/[id]">) {
  await requireAdmin();
  const row = getExam(Number((await params).id), true);
  if (!row) notFound();
  return (
    <>
      <PageHeader
        title="专项卷详情"
        back={{ href: "/admin/exams#saved", label: "全部试卷" }}
        description={
          "版本 #" +
          row.id +
          "　·　" +
          accessNames[row.access] +
          "　·　" +
          { vector: "向量题型", guided: "模型选点与向量题型", ai: "模型命题" }[row.paper.engine]
        }
      />
      <section className="mb-5 flex flex-wrap items-center gap-3 border-y border-rule py-3">
        {(["questions", "solutions", "private"] as const)
          .filter((to) => row.access !== to)
          .map((to) => (
            <ActionButton
              key={to}
              size="default"
              action={publishExam.bind(null, { id: row.id, from: row.access, to, confirm: true })}
              confirm={{
                title: actions[to] + "？",
                description:
                  to === "private"
                    ? "查看链接将无法继续打开此卷。已保存的副本不会消失。"
                    : "家长和老师共用查看链接。" +
                      (to === "solutions" ? "试题与完整答案会一起展示。" : "只显示试题，已下载的解析仍会保留。"),
                confirmText: "确认" + (to === "private" ? "撤回" : "发布"),
              }}
            >
              {actions[to]}
            </ActionButton>
          ))}
        {row.access !== "private" && (
          <Link href={"/materials/exams/" + row.id} className="inline-flex min-h-11 items-center text-brand">
            查看发布效果 →
          </Link>
        )}
      </section>
      <Attempts id={row.id} paper={row.paper} />
      <div className="mx-auto max-w-4xl">
        <PaperReader paper={row.paper} />
      </div>
    </>
  );
}
