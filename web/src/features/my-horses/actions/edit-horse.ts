"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { readHorse, secondCopy } from "../domain/horse-form";
import { lockedWords, unlocked } from "../domain/lock-words";
import { editable } from "../services/editable";
import { loadLocked } from "../services/load-locked";
import { matchParents } from "../services/match-parents";
import { ownedNames } from "../services/owned-names";

export type EditState = { error?: string; field?: string; saved?: boolean };

const HORSE_PAGE = /^\/horses\/[^?#]+(\?[^#]*)?$/;

/** Saves every box on the edit form. The database keeps the old value of each one in the horse's history. */
export async function editHorse(_: EditState, form: FormData): Promise<EditState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const id = String(form.get("animal") ?? "");
  const sb = await editable(id);
  if (!sb) return { error: "Only this horse's owners and people with Can edit can change it." };
  const read = readHorse(form, todayIn(await getTz()));
  if (!read.ok) return { error: read.error, field: read.field };
  // My own list is only the right one to compare with when this horse is on it (a helper edits someone else's horse).
  const owned = await ownedNames(me.userId);
  const dup = owned.some((h) => h.id === id) ? secondCopy(owned, read.values, id) : null;
  if (dup) return { error: dup };
  // A locked box is shown but never sent, so the rest of the form still saves.
  const locked = await loadLocked(id);
  const values = unlocked(read.values, locked);
  const { data, error } = await sb.from("animals").update(values).eq("id", id).select("barn_name");
  const refused = error && lockedWords(error.message);
  if (refused) return { error: refused };
  if (error || !data?.length) return { error: "That didn't save. Check your signal and try again." };
  await matchParents(sb, id, values);
  revalidatePath("/horses", "layout");
  // The saved row is the truth: say so when the database kept the old barn name.
  const kept = (data[0] as { barn_name: string | null }).barn_name;
  if (kept && !read.values.barn_name) return { error: `Everything else saved, but the barn name is still ${kept}. Type a different barn name to change it.` };
  // On a phone the "Saved" line sat under the keyboard, so go back to the horse and say it there.
  const back = String(form.get("back") ?? "");
  if (HORSE_PAGE.test(back) && !back.includes("..")) {
    const [path, query = ""] = back.split("?");
    const q = new URLSearchParams(query);
    q.set("msg", "edited");
    redirect(`${path}?${q.toString()}`);
  }
  return { saved: true };
}
