"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { setRequestHandled } from "@/lib/services/demo-requests";

export async function handleRequest(form: FormData) {
  await requireAdmin();
  const id = z.coerce.number().int().positive().parse(form.get("id"));
  const status = z.enum(["done", "pending"]).parse(form.get("status"));
  setRequestHandled(id, status === "done");
  revalidatePath("/admin", "layout");
}
