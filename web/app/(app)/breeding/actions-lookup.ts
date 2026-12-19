"use server";
import { searchEntities } from "@/lib/data/entities";
import { money, registrySearch, stallionDirectory } from "@/lib/data/breeding";

// ---------- Look-ups for the pickers ----------

export type StallionHit = { ref: string; name: string; line: string; source: "directory" | "registry" };

/** Stallion picker: members' stallions standing at stud, then registry horses by name. */
export async function findStallionsAction(q: string): Promise<{ hits: StallionHit[]; problem: string | null }> {
  const s = String(q ?? "").trim().slice(0, 80);
  if (s.length < 2) return { hits: [], problem: null };
  // Members' stallions first, then every sire we hold records for (the big results/pedigree index), then the pedigree registry.
  const [dir, ent, reg] = await Promise.all([stallionDirectory(s, 6), searchEntities(s, "stallion", 12), registrySearch(s)]);
  const seen = new Set(dir.rows.map((d) => d.name.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim()));
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const hits: StallionHit[] = dir.rows.map((d) => ({ ref: `d:${d.animal_id}`, name: d.name, source: "directory" as const,
    line: [d.station_name ?? "Member's stallion", d.state, d.fee_cents != null ? `fee ${money(d.fee_cents)}${d.fee_year ? ` (${d.fee_year})` : ""}` : null].filter(Boolean).join(" · ") }));
  for (const e of ent.rows) {
    if (e.kind === "person" || seen.has(key(e.name))) continue;
    seen.add(key(e.name));
    hits.push({ ref: `e:${e.slug}`, name: e.name, source: "registry", line: e.detail ?? "Horse records" });
  }
  for (const r of reg.rows) {
    if (seen.has(key(r.name))) continue;
    seen.add(key(r.name));
    hits.push({ ref: `r:${r.horse_id}`, name: r.name, source: "registry",
      line: [r.breed, r.color, r.foaled ? `foaled ${r.foaled}` : null, "registry record"].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) });
  }
  return { hits, problem: reg.problem && ent.state !== "ok" ? reg.problem : null };
}

export type HorsePick = { ref: string; name: string; line: string };

/** Planner picker: registry horses by name (my own horses come with the page). */
export async function findHorsesAction(q: string): Promise<{ hits: HorsePick[]; problem: string | null }> {
  const reg = await registrySearch(String(q ?? "").slice(0, 80));
  return {
    hits: reg.rows.map((r) => ({ ref: `r:${r.horse_id}`, name: r.name,
      line: [r.breed, r.sex, r.color, r.foaled ? `foaled ${r.foaled}` : null].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) })),
    problem: reg.problem,
  };
}

/** Breeding form: any horse we hold records for, by name (the mare need not be mine). */
export async function findAnyHorseAction(q: string): Promise<{ hits: HorsePick[]; problem: string | null }> {
  const term = String(q ?? "").slice(0, 80);
  const [reg, ent] = await Promise.all([registrySearch(term), searchEntities(term.trim(), "all", 12)]);
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const seen = new Set<string>();
  const hits: HorsePick[] = [];
  for (const e of ent.rows) {
    if (e.kind === "person" || seen.has(key(e.name))) continue;
    seen.add(key(e.name));
    hits.push({ ref: `e:${e.slug}`, name: e.name, line: e.detail ?? "Horse records" });
  }
  for (const r of reg.rows) {
    if (seen.has(key(r.name))) continue;
    seen.add(key(r.name));
    hits.push({ ref: `r:${r.horse_id}`, name: r.name,
      line: [r.breed, r.sex, r.color, r.foaled ? `foaled ${r.foaled}` : null].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) });
  }
  return { hits, problem: hits.length ? null : reg.problem };
}
