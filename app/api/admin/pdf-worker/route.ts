import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export async function GET() {
  if (!(await isAdmin())) return new Response(null, { status: 401 });
  const js = await readFile(join(process.cwd(), "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"));
  return new Response(new Uint8Array(js), {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "private, no-cache" },
  });
}
