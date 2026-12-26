"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { fmtDay } from "@/lib/care-dates";
import { FIELD } from "../config/limits";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export type RecordOwnerResult = { ok: boolean; error?: string };

export async function recordOwnerAction(_: RecordOwnerResult | null, form: FormData): Promise<RecordOwnerResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again." };
  const animal = String(form.get("animal") ?? "").trim();
  const name = String(form.get("owner") ?? "").trim().slice(0, FIELD.line);
  const since = String(form.get("since") ?? "").trim();
  if (!name || !UUID_RE.test(animal)) return { ok: false, error: "Type the owner's name." };
  if (since && !DAY_RE.test(since)) return { ok: false, error: "Pick the day this owner started." };
  const sb = await supabaseServer();
  // Saving an owner ends the one before it on that day, so a day before the newest owner's would leave the list backwards.
  const newest = await sb.from("stablebook_owner_history").select("owner_name,started_on").eq("animal_id", animal).eq("owner_id", me.userId).eq("status", "current").maybeSingle();
  const last = newest.data as { owner_name: string; started_on: string } | null;
  if (last && since && since < last.started_on) return { ok: false, error: `${last.owner_name} is on the list since ${fmtDay(last.started_on)}. Pick that day or a later one.` };
  const { error } = await sb.rpc("stablebook_record_owner", { p_animal: animal, p_owner_name: name, p_started: since || null, p_source: "papers" });
  if (error) return { ok: false, error: error.code === "42501" ? "Only this horse's owner can add to this list." : "That didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true };
}
