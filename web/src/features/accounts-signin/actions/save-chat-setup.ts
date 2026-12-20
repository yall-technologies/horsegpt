"use server";
import { splitBarnName } from "@/lib/horse-names";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { slugify } from "@features/social-feed";
import { isState } from "@core/config/states";
import { events as eventsOf, farmName } from "../domain/setup-helpers";
import type { Answers, Ctx, RoleKey } from "../domain/setup-types";
import { ROLE_KEYS, clean } from "../domain/setup-actions-shared";
import { saveAnswers } from "../services/save-answers";

const BARE_3 = 3;
const BARE_4 = 4;
const BARE_12 = 12;
const BARE_120 = 120;
export type ChatSetupPayload = { roles: RoleKey[]; town: string | null; state: string | null; answers: Answers; skipped: string[]; later: string[] };

export type ChatSetupResult = { error?: string; notes?: string[] };

// "Save my profile" at the end of the chat. Writes what fits the existing tables (accounts, profiles, animals)
// and sends the full answer set to setup_answers_save (new; until it exists, extra answers stay on the Add later list).
export async function saveChatSetup(p: ChatSetupPayload): Promise<ChatSetupResult> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const roles = (p.roles ?? []).filter((r) => ROLE_KEYS.includes(r));
  const c: Ctx = { firstName: me.firstName, lastName: me.lastName, town: p.town, state: p.state, roles, answers: p.answers ?? {}, skipped: p.skipped ?? [] };
  const one = (id: string) => { const v = c.answers[id]; return clean(Array.isArray(v) ? v[0] : v, BARE_120); };
  const sb = await supabaseServer();
  const problems: string[] = [];
  const notes: string[] = [];

  const { error: accErr } = await sb.from("accounts").update({ roles, setup_done_at: new Date().toISOString() }).eq("user_id", me.userId);
  if (accErr) return { error: "Your profile didn't save. Check your signal and try again." };

  const disciplines = eventsOf(c).slice(0, BARE_12);
  const state = p.state && isState(p.state) ? p.state : null;
  async function page(kind: string, name: string, extra: Record<string, unknown>) {
    let slug = slugify(name) || "page";
    if (slug.length < BARE_3) slug = `${slug}-page`;
    for (let i = 0; i < BARE_4; i++) {
      const { data, error } = await sb.from("profiles").insert({ kind, name: name.slice(0, BARE_120), slug, ...extra }).select("id").single();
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
      // Only the owner's own answer sets a visibility; no answer leaves the database default (public by default).
      ...(one("F4") ? { visibility: one("F4") === "Yes, members can find it" ? "members" : "private" } : {}) });
  }
  const bizName = one("X2") === "Yes, same name" ? null : one("X2") === "Different name" ? one("X2n") : one("X2");
  if (roles.includes("business") && bizName) await page("business", bizName, { city: p.town || null, state });
  if (roles.includes("producer") && one("P1")) await page("event", one("P1"), { state });

  const horse = one("O2a");
  if (horse) {
    const barn = one("O2b") === "Barn name";
    // 2.99: "Baby Bear or crook" typed as a barn name became one name; the first is the barn name.
    const { error } = await sb.from("animals").insert({ name: horse, barn_name: barn ? splitBarnName(horse).barn : null, farm_id: farmId });
    if (error) problems.push(horse);
  }
  const stallion = one("B2");
  if (stallion) {
    const { error } = await sb.from("animals").insert({ name: stallion, sex: "stallion", farm_id: one("B3").startsWith("At ") ? farmId : null });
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
