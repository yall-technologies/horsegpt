"use server";
import { getMe } from "@core/supabase/server";
import { decideStopFix } from "../data/stop-extras";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/stops-shared";

export async function decideStopFixAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "fix"), take = f.get("take") === "1";
  if (!id || !(await getMe())?.isAdmin) return no("Only reviewers can do that.");
  const r = await decideStopFix(id, take);
  if (!r.ok) return no(r.error);
  refresh(uuidOrNull(f, "stop"));
  return { ok: true, message: take ? "Changed." : "Left as it was." };
}
