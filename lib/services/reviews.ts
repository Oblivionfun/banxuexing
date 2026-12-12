import "server-only";
import type { z } from "zod";
import { getDb } from "@/lib/db";
import { reviews } from "@/lib/db/schema";
import { getCourseware, logActivity } from "@/lib/queries";
import type { reviewSchema } from "@/lib/study";
import { todayKey } from "@/lib/time";

export function recordReview({ deckId, page, date, correct, note }: z.output<typeof reviewSchema>) {
  return getDb().transaction(tx => {
    const row = getCourseware(deckId);
    if (!row?.deck.pages[page]?.answer || date > todayKey()) return false;
    const { id } = tx.insert(reviews).values({ deckId, page, date, correct, note }).returning({ id: reviews.id }).get();
    logActivity({ entityType: "review", entityId: id, action: "create", summary: "教务已核对复测结果" });
    return true;
  });
}
