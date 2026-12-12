import { isAdmin, isViewer } from "@/lib/auth";
import { getCourseware } from "@/lib/queries";
import { renderDeck } from "@/lib/services/courseware-pptx";

export async function GET(_request: Request, { params }: RouteContext<"/api/courseware/[id]">) {
  if (!(await isViewer())) return new Response(null, { status: 401 });
  const row = getCourseware(Number((await params).id), await isAdmin());
  if (!row) return new Response(null, { status: 404 });
  const file = await renderDeck(row.deck);
  const title = row.deck.title.replace(/[\\/:*?"<>|]/g, "-");
  return new Response(file, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="lesson-${row.id}.pptx"; filename*=UTF-8''${encodeURIComponent(title)}.pptx`,
      "Cache-Control": "private, no-store",
    },
  });
}
