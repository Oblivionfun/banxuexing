import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { isViewer } from "@/lib/auth";
import { contentDisposition } from "@/lib/file-types";
import { companionReportPath } from "@/lib/services/companion-report";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isViewer())) return NextResponse.json({ error: "需要查看链接" }, { status: 401 });

  const file = await open(companionReportPath(), "r").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!file) return NextResponse.json({ error: "陪伴方案尚未生成" }, { status: 404 });

  try {
    const stat = await file.stat();
    if (!stat.isFile() || !stat.size) {
      await file.close();
      return NextResponse.json({ error: "陪伴方案尚未生成" }, { status: 404 });
    }
    return new NextResponse(Readable.toWeb(file.createReadStream()) as ReadableStream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition("attachment", "高考全年陪伴方案.pdf"),
        "Content-Length": String(stat.size),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    await file.close();
    throw error;
  }
}
