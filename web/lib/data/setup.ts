"use server";
import { splitBarnName } from "@/lib/horse-names";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { slugify } from "@/lib/profiles";
import { isState } from "@/lib/states";
import { EVENTS, ROLE_INFO, events as eventsOf, farmName, type Answers, type Ctx, type RoleKey } from "@/lib/setup-questions";
import { isMissing } from "./safe";

const ROLE_KEYS = ROLE_INFO.map((r) => r.key);
const clean = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

export type FormSetupState = { error?: string; field?: string };

// Plain form (no chat): name, home town, state, roles, events. Saves to the existing accounts columns.
// "Next" goes on to the chat questions; "Save" finishes here.
export async function saveSetupForm(_: FormSetupState, form: FormData): Promise<FormSetupState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const first = clean(form.get("first_name"), 61);
  const last = clean(form.get("last_name"), 61);
  const town = clean(form.get("town"), 81);
  const state = clean(form.get("state"), 2);
  const roles = form.getAll("roles").map(String).filter((r): r is RoleKey => ROLE_KEYS.includes(r as RoleKey));
  const evs = form.getAll("events").map(String).filter((e) => EVENTS.includes(e)).slice(0, 12);
  const toChat = form.get("go") === "chat";
  if (!first || !last) return { error: "Type your first and last name.", field: first ? "last_name" : "first_name" };
  if (first.length > 60 || last.length > 60) return { error: "Names can be up to 60 letters.", field: "first_name" };
  if (town.length > 80) return { error: "Town can be up to 80 letters.", field: "town" };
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
  redirect(toChat ? `/setup/chat${evs.length ? `?events=${encodeURIComponent(evs.join("|"))}` : ""}` : "/chat");
}

export type ChatSetupPayload = { roles: RoleKey[]; town: string | null; state: string | null; answers: Answers; skipped: string[]; later: string[] };
export type ChatSetupResult = { error?: string; notes?: string[] };

// "Save my profile" at the end of the chat. Writes what fits the existing tables (accounts, profiles, animals)
// and sends the full answer set to setup_answers_save (new; until it exists, extra answers stay on the Add later list).
export async function saveChatSetup(p: ChatSetupPayload): Promise<ChatSetupResult> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const roles = (p.roles ?? []).filter((r) => ROLE_KEYS.includes(r));
  const c: Ctx = { firstName: me.firstName, lastName: me.lastName, town: p.town, state: p.state, roles, answers: p.answers ?? {}, skipped: p.skipped ?? [] };
  const one = (id: string) => { const v = c.answers[id]; return clean(Array.isArray(v) ? v[0] : v, 120); };
  const sb = await supabaseServer();
  const problems: string[] = [];
  const notes: string[] = [];

  const { error: accErr } = await sb.from("accounts").update({ roles, setup_done_at: new Date().toISOString() }).eq("user_id", me.userId);
  if (accErr) return { error: "Your profile didn't save. Check your signal and try again." };

  const disciplines = eventsOf(c).slice(0, 12);
  const state = p.state && isState(p.state) ? p.state : null;
  async function page(kind: string, name: string, extra: Record<string, unknown>) {
    let slug = slugify(name) || "page";
    if (slug.length < 3) slug = `${slug}-page`;
    for (let i = 0; i < 4; i++) {
      const { data, error } = await sb.from("profiles").insert({ kind, name: name.slice(0, 120), slug, ...extra }).select("id").single();
      if (!error) return data.id as string;
      if (error.code !== "23505") break;
      slug = `${slugify(name)}-${randomBytes(2).toString("hex")}`;
    }
    problems.push(`the page for ${name}`);
    return null;
  }

  let farmId: string | null = null;
  const farm = farmName(c);
  if (farm) {
    const town = one("F3") === "Different town" ? one("F3n") : p.town;
    farmId = await page("farm", farm, { city: town || null, state, disciplines,
      visibility: one("F4") === "Yes, members can find it" ? "members" : "private" });
  }
  const bizName = one("X2") === "Yes, same name" ? null : one("X2") === "Different name" ? one("X2n") : one("X2");
  if (roles.includes("business") && bizName) await page("business", bizName, { city: p.town || null, state, visibility: "private" });
  if (roles.includes("producer") && one("P1")) await page("event", one("P1"), { state, visibility: "private" });

  const horse = one("O2a");
  if (horse) {
    const barn = one("O2b") === "Barn name";
    // 2.99: "Baby Bear or crook" typed as a barn name became one name; the first is the barn name.
    const { error } = await sb.from("animals").insert({ name: horse, barn_name: barn ? splitBarnName(horse).barn : null, farm_id: farmId, visibility: "members" });
    if (error) problems.push(horse);
  }
  const stallion = one("B2");
  if (stallion) {
    const { error } = await sb.from("animals").insert({ name: stallion, sex: "stallion", farm_id: one("B3").startsWith("At ") ? farmId : null, visibility: "members" });
    if (error) problems.push(stallion);
  }

  const saved = await saveAnswers(c.answers, c.skipped, p.later ?? [], true);
  if (!saved) notes.push("Some answers (like associations and levels) are kept for later: they show on your Add later list until profiles can hold them.");

  revalidatePath("/account");
  revalidatePath("/profiles");
  revalidatePath("/horses");
  if (problems.length) return { error: `Most of your profile saved, but not ${problems.join(", ")}. You can add ${problems.length === 1 ? "it" : "them"} from your profile.`, notes };
  return { notes };
}

// Backend (20261216140000_horsegpt_profiles_social.sql): one row per question in horsegpt.setup_answers.
//   setup_start(p_estimated_total) -> new session; setup_answer(p_question, p_answer jsonb, p_skip, p_estimated_total)
//   -> status 'saved'|'skipped'|'already'|'capped' (capped and skipped go on the Add later list);
//   setup_finish() marks setup done. Question ids must be in horsegpt.setup_questions, so the chat's typed
//   follow-ups ride on their parent question: F1n -> F1 {name}, F3n -> F3 {town}, X2n -> X2 {name},
//   R2n -> R2 {competes_as} (setup_answer copies competes_as to accounts.competes_as).
const FOLLOW_UPS: Record<string, [string, string]> = { F1n: ["F1", "name"], F3n: ["F3", "town"], X2n: ["X2", "name"], R2n: ["R2", "competes_as"] };

async function saveAnswers(answers: Answers | Record<string, unknown>, skipped: string[], later: string[], wholeChat = false): Promise<boolean> {
  const sb = await supabaseServer();
  const a = answers as Record<string, unknown>;
  const ids = Object.keys(a).filter((id) => !FOLLOW_UPS[id] && a[id] != null && a[id] !== "");
  const skips = [...new Set([...skipped, ...later])].filter((id) => !FOLLOW_UPS[id] && !ids.includes(id));
  const total = Math.min(50, Math.max(1, ids.length + skips.length));
  try {
    if (wholeChat) {
      const { error } = await sb.rpc("setup_start", { p_estimated_total: total });
      if (error) return false;
    }
    let allSaved = true;
    for (const id of ids) {
      const body: Record<string, unknown> = { value: a[id] };
      for (const [f, [parent, key]] of Object.entries(FOLLOW_UPS)) if (parent === id && a[f] != null && a[f] !== "") body[key] = Array.isArray(a[f]) ? (a[f] as unknown[])[0] : a[f];
      const { data, error } = await sb.rpc("setup_answer", { p_question: id, p_answer: body, p_skip: false, p_estimated_total: total });
      if (error) { if (isMissing(error)) return false; allSaved = false; continue; }
      const status = (Array.isArray(data) ? data[0]?.status : null) as string | null;
      if (status === "capped") allSaved = false;
    }
    for (const id of skips) {
      const { error } = await sb.rpc("setup_answer", { p_question: id, p_skip: true });
      if (error && isMissing(error)) return false;
    }
    if (wholeChat) {
      const { error } = await sb.rpc("setup_finish");
      if (error) return false;
    }
    return allSaved;
  } catch {
    return false;
  }
}
