import "server-only";
import { statSync } from "node:fs";
import path from "node:path";
import { dataDir, getDb } from "@/lib/db";
import { logActivity, setSetting } from "@/lib/queries";

export function companionReportPath() {
  return path.join(dataDir(), "reports", "companion.pdf");
}

export function companionReportUpdatedAt() {
  const file = statSync(companionReportPath(), { throwIfNoEntry: false });
  return file?.isFile() && file.size ? file.mtime : null;
}

export function saveCompanionReportSettings(profile: string, plan: string) {
  getDb().transaction(() => {
    setSetting("report_profile", profile);
    setSetting("report_plan", plan);
    logActivity({
      action: "update",
      entityType: "settings",
      entityId: "companion-report",
      summary: "更新陪伴方案的学情与全年规划",
    });
  });
}
