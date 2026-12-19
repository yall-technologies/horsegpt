import "server-only";
import { findPrograms, programItems, type ProgramItem } from "./results-read";
import { myDeadlines, type Deadline, type Nomination } from "./programs";

import { need } from "../../src/core/data/need.ts";
export type Upcoming = { horse: string; program: string; label: string; due: string; amount: string | null; slug: string | null };
const fromAppDeadline = (d: Deadline): Upcoming => ({
  horse: d.horse_name, program: d.program, label: d.deadline, due: d.due_on,
  amount: d.fee_cents != null ? (d.fee_cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" }) : null, slug: null,
});

const iso = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
export const today = () => new Date().toISOString().slice(0, 10);

// Fee items that are still ahead, for the years a horse is nominated (or every year when no year was given).
export function upcomingFees(items: ProgramItem[], n: Nomination, slug: string | null): Upcoming[] {
  const now = today();
  return items.filter((i) => i.kind === "fee" && (iso(i.due) ?? "") >= now && (n.year == null || i.year == null || i.year === String(n.year)))
    .map((i) => ({ horse: n.horse, program: n.program, label: i.label ?? "Fee due", due: iso(i.due)!, amount: i.amount, slug }));
}

// Upcoming deadlines for every nominated horse: the app's own program deadlines plus fee due dates
// published by the program (results database), soonest first. Also returns program name -> slug.
export async function upcomingForNominations(noms: Nomination[]): Promise<{ rows: Upcoming[]; slugs: Map<string, string>; error: string | null }> {
  const names = [...new Set(noms.map((n) => n.program))].slice(0, 8);
  const slugs = new Map<string, string>();
  const [app, ...found] = await Promise.all([myDeadlines(365), ...names.map((nm) => findPrograms(nm))]);
  names.forEach((nm, i) => {
    const f = need(found[i], "found[i]");
    const hit = f.ok ? f.data.find((p) => p.name.toLowerCase() === nm.toLowerCase()) : undefined;
    if (hit) slugs.set(nm.toLowerCase(), hit.slug);
  });
  const items = await Promise.all([...slugs.values()].map((s) => programItems(s)));
  const bySlug = new Map([...slugs.values()].map((s, i) => [s, need(items[i], "items[i]").ok ? need(items[i], "items[i]").data : []]));
  const rows: Upcoming[] = app.ok ? app.data.map(fromAppDeadline) : [];
  for (const n of noms) {
    const slug = slugs.get(n.program.toLowerCase());
    if (slug) rows.push(...upcomingFees(bySlug.get(slug) ?? [], n, slug));
  }
  const seen = new Set<string>();
  const uniq = rows.filter((r) => { const k = `${r.horse}|${r.program}|${r.label}|${r.due}`.toLowerCase(); return seen.has(k) ? false : (seen.add(k), true); });
  return { rows: uniq.sort((a, b) => a.due.localeCompare(b.due)), slugs, error: app.ok ? null : app.error };
}
