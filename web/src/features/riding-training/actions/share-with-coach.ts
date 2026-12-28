"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { WHAT_CHARS } from "../config/limits";
import { shareError, shareTo, hasCoach } from "../data/share-with";
import type { CoachState } from "./share-ride";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Share an existing ride with another coach.
export async function shareWithCoach(_: CoachState, form: FormData): Promise<CoachState> {
  const log = String(form.get("log") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, WHAT_CHARS);
  if (!UUID.test(log)) return { error: "Reload and try again." };
  if (!hasCoach(form)) return { error: "Search for your coach by name and tap them." };
  const sb = await supabaseServer();
  const { error } = await shareTo(sb, log, form, note);
  if (error) return { error: shareError(error.message) };
  revalidatePath(`/coaching/${log}`);
  return { done: "Shared. Your coach gets a notice." };
}
