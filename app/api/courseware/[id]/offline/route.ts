import { isAdmin } from "@/lib/auth";
import { contentDisposition } from "@/lib/file-types";
import { getCourseware } from "@/lib/queries";
import { renderOfflineClassroom } from "@/lib/services/courseware-html";

export async function GET(_request: Request, { params }: RouteContext<"/api/courseware/[id]/offline">) {
  if (!(await isAdmin())) return new Response(null, { status: 403 });
  const { id } = await params;
  const row = /^[1-9]\d*$/.test(id) && getCourseware(Number(id), true);
  if (!row) return new Response(null, { status: 404 });
  return new Response(await renderOfflineClassroom(row.deck), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": contentDisposition("attachment", row.deck.title + ".html"),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; frame-ancestors 'none'",
    },
  });
}
