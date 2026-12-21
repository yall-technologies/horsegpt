"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isState } from "@core/config/states";
import { EVENTS } from "../config/setup-choices";
import type { RoleKey } from "../domain/setup-types";
import { ROLE_KEYS, clean } from "../domain/setup-actions-shared";
import { saveAnswers } from "../services/save-answers";

const BARE_12 = 12;
const BARE_60 = 60;
const BARE_61 = 61;
const BARE_80 = 80;
const BARE_81 = 81;
export type FormSetupState = { error?: string; field?: string };

// Plain form (no chat): name, home town, state, roles, events. Saves to the existing accounts columns.
// "Next" goes on to the chat questions; "Save" finishes here.
export async function saveSetupForm(_: FormSetupState, form: FormData): Promise<FormSetupState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const first = clean(form.get("first_name"), BARE_61);
  const last = clean(form.get("last_name"), BARE_61);
  const town = clean(form.get("town"), BARE_81);
  const state = clean(form.get("state"), 2);
  const roles = form.getAll("roles").map(String).filter((r): r is RoleKey => ROLE_KEYS.includes(r as RoleKey));
  const evs = form.getAll("events").map(String).filter((e) => EVENTS.includes(e)).slice(0, BARE_12);
  const toChat = form.get("go") === "chat";
  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name" };
  if (first.length > BARE_60 || last.length > BARE_60) return { error: "Names can be up to 60 letters.", field: "first_name" };
  if (town.length > BARE_80) return { error: "Town can be up to 80 letters.", field: "town" };
  if (state && !isState(state)) return { error: "Pick your state from the list.", field: "state" };
  if (toChat && roles.length === 0) return { error: "Pick at least one thing you do with horses, so the questions fit you.", field: "roles" };
  const sb = await supabaseServer();
  const { error } = await sb.from("accounts").update({
    first_name: first, last_name: last, city: town || null, residence_state: state || null, roles,
    ...(toChat ? {} : { setup_done_at: new Date().toISOString() }),
  }).eq("user_id", me.userId);
  if (error) return { error: "Your profile didn't save. Check your signal and try again." };
  if (evs.length) await saveAnswers({ R1: evs }, [], []);
  revalidatePath("/account");
  redirect(toChat ? `/setup/chat${evs.length ? `?events=${encodeURIComponent(evs.join("|"))}` : ""}` : "/setup/claim");
}
