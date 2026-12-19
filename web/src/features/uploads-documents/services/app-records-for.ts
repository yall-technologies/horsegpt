import "server-only";
import { Cite, Sb, line } from "../domain/app-records-shared";
import { findAppHorses } from "./find-app-horses";
import { findAppPages } from "./find-app-pages";
import { horsePath } from "./horse-path";
import { LIST } from "../config/limits";

// For the "Ask about this horse" button: what our own records hold under that name, put in the prompt.
export async function appRecordsFor(sb: Sb, name: string, cite: Cite): Promise<string | null> {
  const [horses, pages] = await Promise.all([findAppHorses(sb, name, LIST.appHorses), findAppPages(sb, name, undefined, LIST.appPages)]);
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
