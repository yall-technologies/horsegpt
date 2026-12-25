import "server-only";
import { AppHorse, AppPage, COLS, Cite, Sb, line } from "../domain/app-records-shared";
import { horsePath } from "./horse-path";
import { LIST } from "../config/limits";

// The member's OWN farms and horses, put in the prompt on every question, so "which horses are at <my farm>" or
// "how many horses do I have" never depends on the model choosing to call a lookup. Also the horses other people
// shared with them (owner shares, ties, barn access). Ranches have 35+ horses: up to 400 are listed, one line each.
export async function memberRecordsFor(sb: Sb, userId: string, cite: Cite): Promise<string | null> {
  const [pg, an, sh, ti] = await Promise.all([
    sb.from("profiles").select("id,slug,kind,name,city,state").eq("owner_id", userId).in("kind", ["farm", "business", "trainer"]).limit(LIST.memberPages),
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
  return `\nThis member's OWN farms and horses in HorseGPT (always loaded, complete list). For "how many horses do I have", "which horses are at <farm>" or "tell me about my horse" answer from this list first and cite the numbers as the HorseGPT page. These numbers belong only to what this list says about each horse or page: never put one after saved research, a calculation, a search, a rule or general knowledge. When the question is not about their own animals or pages, leave this list out of the answer. Only these horses are theirs: never call a horse from research, the wiki or the web theirs, and never say a horse is missing when it is in this list (a horse "not on a farm page" is still theirs).\n${out.join("\n")}`;
}
