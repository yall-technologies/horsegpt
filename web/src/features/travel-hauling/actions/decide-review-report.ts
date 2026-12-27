"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { decideReviewReport } from "../data/reviews";
import { no, text, uuidOrNull, type FormResult } from "../domain/form";

export async function decideReviewReportAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "review"), kind = text(f, "kind"), hide = f.get("hide") === "1";
  if (!id || (kind !== "haul" && kind !== "stop") || !(await getMe())?.isAdmin) return no("Only reviewers can do that.");
  const r = await decideReviewReport(kind, id, hide);
  if (!r.ok) return no(r.error);
  revalidatePath("/travel/stops/review");
  return { ok: true, message: hide ? "Hidden. Only its writer and reviewers see it now." : "Left up." };
}
