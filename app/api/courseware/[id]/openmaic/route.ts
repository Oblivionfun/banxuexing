import { CLASSROOM_ZIP_EXTENSION } from "@openmaic/exporter/zip";
import { isAdmin } from "@/lib/auth";
import { contentDisposition } from "@/lib/file-types";
import { getCourseware } from "@/lib/queries";
import { renderClassroomZip } from "@/lib/services/courseware-openmaic";

export async function GET(_request: Request, { params }: RouteContext<"/api/courseware/[id]/openmaic">) {
  if (!(await isAdmin())) return new Response(null, { status: 403 });
  const { id } = await params;
  const row = /^[1-9]\d*$/.test(id) && getCourseware(Number(id), true);
  if (!row) return new Response(null, { status: 404 });
  const file = await renderClassroomZip(row.deck);
  return new Response(file, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition("attachment", row.deck.title + CLASSROOM_ZIP_EXTENSION),
      "Cache-Control": "private, no-store",
    },
  });
}
