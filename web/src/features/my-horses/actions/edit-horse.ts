"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { shortDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { readHorse, secondCopy } from "../domain/horse-form";
import { lockedWords, unlocked } from "../domain/lock-words";
import { editable } from "../services/editable";
import { loadLocked } from "../services/load-locked";
import { matchParents } from "../services/match-parents";
import { ownedNames } from "../services/owned-names";

export type EditState = { error?: string; field?: string; saved?: boolean;
  /** The horse's updated_at to compare on the next save, and when someone else changed it. */
  seen?: string; changed?: string };

const HORSE_PAGE = /^\/horses\/[^?#]+(\?[^#]*)?$/;

/** Saves every box on the edit form. The database keeps the old value of each one in the horse's history. */
export async function editHorse(prev: EditState, form: FormData): Promise<EditState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const id = String(form.get("animal") ?? "");
  const seen = String(form.get("seen") ?? "");
  const kept = { seen: prev.seen };
  const sb = await editable(id);
  if (!sb) return { ...kept, error: "Only this horse's owners and people with Can edit can change it." };
  const tz = await getTz();
  const read = readHorse(form, todayIn(tz));
  if (!read.ok) return { ...kept, error: read.error, field: read.field };
  // My own list is only the right one to compare with when this horse is on it (a helper edits someone else's horse).
  const owned = await ownedNames(me.userId);
  const dup = owned.some((h) => h.id === id) ? secondCopy(owned, read.values, id) : null;
  if (dup) return { ...kept, error: dup };
  // A locked box is shown but never sent, so the rest of the form still saves.
  const locked = await loadLocked(id);
  const values = unlocked(read.values, locked);
  // Only save over the copy this person was looking at.
  const update = sb.from("animals").update(values).eq("id", id);
  const { data, error } = await (seen ? update.eq("updated_at", seen) : update).select("barn_name");
  const refused = error && lockedWords(error.message);
  if (refused) return { ...kept, error: refused };
  // The exact text the database sends, microseconds and all: a rounded date would never match.
  const stamp = async () => ((await sb.from("animals").select("updated_at").eq("id", id).maybeSingle()).data as { updated_at: string } | null)?.updated_at;
  if (!error && !data?.length && seen) {
    const now = await stamp();
    if (now && now !== seen) {
      const day = ymdIn(now, tz);
      return { seen: now, changed: day === todayIn(tz) ? timeIn(now, tz) : `${shortDate(day, todayIn(tz))}, ${timeIn(now, tz)}` };
    }
  }
  if (error || !data?.length) return { ...kept, error: "That didn't save. Check your signal and try again." };
  await matchParents(sb, id, values);
  revalidatePath("/horses", "layout");
  // Read after the parents are matched, in case that touched the horse again.
  const after = await stamp();
  // The saved row is the truth: say so when the database kept the old barn name.
  const barn = (data[0] as { barn_name: string | null }).barn_name;
  if (barn && !read.values.barn_name) return { seen: after, error: `Everything else saved, but the barn name is still ${barn}. Type a different barn name to change it.` };
  // On a phone the "Saved" line sat under the keyboard, so go back to the horse and say it there.
  const back = String(form.get("back") ?? "");
  if (HORSE_PAGE.test(back) && !back.includes("..")) {
    const [path, query = ""] = back.split("?");
    const q = new URLSearchParams(query);
    q.set("msg", "edited");
    redirect(`${path}?${q.toString()}`);
  }
  return { saved: true, seen: after };
}
