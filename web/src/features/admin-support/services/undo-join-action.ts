"use server";
import { saidThrown } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { undoJoin } from "@/lib/names-admin";
import type { AdminState } from "./save-listing-action";

// Takes one name off a person's page. It is remembered, so the nightly run never joins that name again by itself.
export async function undoJoinAction(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await getMe();
  if (!me?.isAdmin) return { error: "Only HorseGPT admins can undo a join." };
  try {
    if (!(await undoJoin(me.userId, String(f.get("slug") ?? ""), String(f.get("reason") ?? "").trim() || null))) return { error: "That join was already undone. Reload the list." };
  } catch (e) { return { error: saidThrown(e) }; }
  revalidatePath("/admin/same-names");
  revalidatePath("/studio/match");
  return { ok: "Undone. The two pages are separate again and will stay that way." };
}
