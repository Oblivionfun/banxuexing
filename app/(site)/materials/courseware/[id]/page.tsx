import { ReviewList } from "@/components/site/review-list";
import { ReturnLink } from "@/components/site/reading-flow";
import { notFound } from "next/navigation";
import { CoursewareReader } from "@/components/site/courseware-reader";
import { WeChatDownloadHint } from "@/components/site/wechat-hint";
import { Button } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth";
import { getCourseware } from "@/lib/queries";

export const metadata = { title: "讲解与自测" };

export default async function CoursewarePage({ params }: PageProps<"/materials/courseware/[id]">) {
  await requireViewer();
  const row = getCourseware(Number((await params).id));
  if (!row) notFound();
  return <div className="reading-detail mx-auto max-w-3xl">
    <ReturnLink href="/materials?view=decks" label="讲解与自测" />
    <h1 className="mb-6 text-2xl font-semibold wrap-anywhere">{row.deck.title}</h1>
    <CoursewareReader deck={row.deck} />
      <ReviewList deckId={row.id} />
    <Button className="mt-6" asChild><a href={`/api/courseware/${row.id}`}>下载 PPTX</a></Button>
    <WeChatDownloadHint />
  </div>;
}
