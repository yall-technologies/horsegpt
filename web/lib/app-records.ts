import "server-only";
import type { supabaseServer } from "@/lib/supabase/server";

// HorseGPT's own records (horses on member pages, farms and businesses with their horse lists). The chat reads these
// first and cites them as the app page. Row security decides what the member may see.
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Cite = (label: string, href: string) => number;

export type AppHorse = {
  id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null;
  foal_year: number | null; sire: string | null; dam: string | null; registry_ref: string | null; farm_id: string | null;
};
export type AppPage = { id: string; slug: string; kind: string; name: string; city: string | null; state: string | null; about: string | null };

const COLS = "id,name,barn_name,breed,sex,color,foal_year,sire,dam,registry_ref,farm_id";
const like = (s: string) => `%${s.replace(/[%_,()]/g, " ").trim()}%`;

export const horsePath = (a: Pick<AppHorse, "id" | "name" | "registry_ref">) =>
  a.registry_ref ? `/horses/${encodeURIComponent(a.registry_ref)}?name=${encodeURIComponent(a.name)}` : `/horses/a-${a.id}`;

// "Tell me about Bear" (the "Ask about this horse" button) -> "Bear". null = not that kind of question.
export function askedAbout(message: string): string | null {
  const m = /^tell me about (.{2,80}?)[\s?.!]*$/i.exec(message.trim());
  return m ? m[1] : null;
}

export async function findAppHorses(sb: Sb, name: string, limit = 10): Promise<AppHorse[]> {
  const { data, error } = await sb.from("animals").select(COLS).is("hidden_at", null)
    .or(`name.ilike.${like(name)},barn_name.ilike.${like(name)}`).limit(limit);
  if (error) { console.error("app horses", error.message); return []; }
  return (data ?? []) as AppHorse[];
}

export async function findAppPages(sb: Sb, name: string, kind?: string, limit = 5): Promise<AppPage[]> {
  let q = sb.from("profiles").select("id,slug,kind,name,city,state,about").ilike("name", like(name)).limit(limit);
  if (kind) q = q.eq("kind", kind);
  const { data, error } = await q;
  if (error) { console.error("app pages", error.message); return []; }
  return (data ?? []) as AppPage[];
}

export async function horsesOfPage(sb: Sb, pageId: string): Promise<AppHorse[]> {
  const { data, error } = await sb.from("animals").select(COLS).eq("farm_id", pageId).is("hidden_at", null).order("name").limit(200);
  if (error) { console.error("page horses", error.message); return []; }
  return (data ?? []) as AppHorse[];
}

export function horseFacts(a: AppHorse, farm?: string | null) {
  return {
    registered_name: a.name, barn_name: a.barn_name ?? undefined, breed: a.breed ?? undefined, sex: a.sex ?? undefined, color: a.color ?? undefined,
    foaled: a.foal_year ?? undefined, sire: a.sire ?? undefined, dam: a.dam ?? undefined, farm: farm ?? undefined,
  };
}

const line = (a: AppHorse, n: number, farm?: string | null) =>
  `- ${a.barn_name ? `${a.barn_name} (registered name ${a.name})` : a.name}${a.breed ? `, ${a.breed}` : ""}${a.sex ? `, ${a.sex}` : ""}${a.color ? `, ${a.color}` : ""}${a.foal_year ? `, foaled ${a.foal_year}` : ""}${a.sire ? `, sire ${a.sire}` : ""}${a.dam ? `, dam ${a.dam}` : ""}${farm ? `, at ${farm}` : ""} [${n}]`;

// For the "Ask about this horse" button: what our own records hold under that name, put in the prompt.
export async function appRecordsFor(sb: Sb, name: string, cite: Cite): Promise<string | null> {
  const [horses, pages] = await Promise.all([findAppHorses(sb, name, 5), findAppPages(sb, name, undefined, 3)]);
  if (!horses.length && !pages.length) return null;
  const farmIds = [...new Set(horses.map((h) => h.farm_id).filter((x): x is string => !!x))];
  const farms = new Map<string, string>();
  if (farmIds.length) {
    const { data } = await sb.from("profiles").select("id,name").in("id", farmIds);
    for (const f of (data ?? []) as { id: string; name: string }[]) farms.set(f.id, f.name);
  }
  const out = horses.map((h) => line(h, cite(`${h.name}, HorseGPT horse page`, horsePath(h)), h.farm_id ? farms.get(h.farm_id) : null));
  for (const p of pages) out.push(`- ${p.kind} page ${p.name}${p.city ? `, ${p.city}` : ""}${p.state ? ` ${p.state}` : ""} [${cite(`${p.name} (HorseGPT page)`, `/profiles/${p.slug}`)}]`);
  return `\nHorseGPT's own records for "${name}" (the app is the source; cite these numbers and call them the HorseGPT page, not the web):\n${out.join("\n")}\nAnswer from these records first. A field not listed here is not in our records: say so, do not fill it in from the web unless the member asks you to look it up.`;
}

// The member's OWN farms and horses, put in the prompt on every question, so "which horses are at <my farm>" or
// "how many horses do I have" never depends on the model choosing to call a lookup. Also the horses other people
// shared with them (owner shares, ties, barn access). Ranches have 35+ horses: up to 400 are listed, one line each.
export async function memberRecordsFor(sb: Sb, userId: string, cite: Cite): Promise<string | null> {
  const [pg, an, sh, ti] = await Promise.all([
    sb.from("profiles").select("id,slug,kind,name,city,state").eq("owner_id", userId).in("kind", ["farm", "business", "trainer"]).limit(12),
    sb.from("animals").select(COLS).eq("owner_id", userId).is("hidden_at", null).order("name").limit(400),
    sb.from("horse_shares").select("animal_id,role").eq("user_id", userId).is("revoked_at", null).limit(400),
    sb.from("animal_ties").select("animal_id,role").eq("party_user_id", userId).limit(400),
  ]);
  const pages = (pg.data ?? []) as Pick<AppPage, "id" | "slug" | "kind" | "name" | "city" | "state">[];
  const horses = (an.data ?? []) as AppHorse[];
  const own = new Set(horses.map((h) => h.id));
  const role = new Map<string, string>();
  for (const r of [...((sh.data ?? []) as { animal_id: string; role: string | null }[]), ...((ti.data ?? []) as { animal_id: string; role: string | null }[])])
    if (!own.has(r.animal_id) && !role.has(r.animal_id)) role.set(r.animal_id, r.role ?? "shared");
  let shared: AppHorse[] = [];
  if (role.size) {
    const { data } = await sb.from("animals").select(COLS).in("id", [...role.keys()]).is("hidden_at", null).order("name").limit(400);
    shared = (data ?? []) as AppHorse[];
  }
  if (!pages.length && !horses.length && !shared.length) return null;
  const byFarm = new Map(pages.map((p) => [p.id, p.name]));
  const out: string[] = [];
  const noFarm = horses.filter((h) => !h.farm_id || !byFarm.has(h.farm_id));
  out.push(`COUNT: this member has ${horses.length} horse${horses.length === 1 ? "" : "s"} of their own in HorseGPT${shared.length ? ` and ${shared.length} shared with them by others` : ""}.`);
  for (const p of pages) {
    const mine = horses.filter((h) => h.farm_id === p.id);
    out.push(`- ${p.kind} page ${p.name}${p.state ? `, ${p.state}` : ""} [${cite(`${p.name} (HorseGPT page)`, `/profiles/${p.slug}`)}]: ${mine.length ? `${mine.length} horse${mine.length === 1 ? "" : "s"}: ${mine.map((h) => h.barn_name || h.name).join(", ")}` : "no horses listed"}`);
  }
  if (pages.length && noFarm.length) out.push(`- not on any of their farm pages yet: ${noFarm.map((h) => h.barn_name || h.name).join(", ")}`);
  out.push("Their own horses:");
  for (const h of horses) out.push(line(h, cite(`${h.name}, HorseGPT horse page`, horsePath(h)), h.farm_id ? byFarm.get(h.farm_id) : null));
  if (shared.length) {
    out.push("Horses shared with them (not owned by them; their role in brackets):");
    for (const h of shared) out.push(`${line(h, cite(`${h.name}, HorseGPT horse page`, horsePath(h)))} (${role.get(h.id)})`);
  }
  return `\nThis member's OWN farms and horses in HorseGPT (always loaded, complete list). For "how many horses do I have", "which horses are at <farm>" or "tell me about my horse" answer from this list first and cite the numbers as the HorseGPT page. Only these horses are theirs: never call a horse from research, the wiki or the web theirs, and never say a horse is missing when it is in this list (a horse "not on a farm page" is still theirs).\n${out.join("\n")}`;
}
