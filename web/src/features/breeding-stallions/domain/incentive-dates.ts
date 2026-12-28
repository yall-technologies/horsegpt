import { daysBetween } from "../../../../lib/incentives.ts";

export const PAID_LABEL: Record<string, string> = { paid: "Paid", unpaid: "Not paid yet", partial: "Part paid", not_needed: "No fee" };

export type Enrolled = { id: string; programId: string | null; program: string; year: number | null; paid: string };
export type OwnDate = { program_id: string; label: string; due_on: string; applies_year: number | null; cost: string | null };
export type ListedDate = { program: string; label: string; due: string; cost: string | null; slug: string | null };
export type Coming = { program: string; label: string; due: string; days: number; soon: boolean; cost: string | null; paid: string | null; slug: string | null; rows: string[] };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const onePaid = (rows: Enrolled[]) => (new Set(rows.map((r) => r.paid)).size === 1 ? (rows[0]?.paid ?? null) : null);

/**
 * The deadlines still ahead for a horse's nominations, soonest first: ours first, then the programs' published
 * lists, leaving out a published one that falls on a day we already have for that program.
 */
export function comingDeadlines(a: { rows: Enrolled[]; own: OwnDate[]; listed: ListedDate[]; today: string; ahead: number; soon: number }): Coming[] {
  const out: Coming[] = [];
  const add = (program: string, label: string, due: string, cost: string | null, slug: string | null, rows: Enrolled[]) => {
    const days = daysBetween(a.today, due);
    if (days < 0 || days > a.ahead || !rows.length) return;
    out.push({ program, label, due, days, soon: days <= a.soon, cost, paid: onePaid(rows), slug, rows: rows.map((r) => r.id) });
  };
  for (const d of a.own) {
    const rows = a.rows.filter((r) => r.programId === d.program_id && (d.applies_year == null || r.year == null || r.year === d.applies_year));
    add(rows[0]?.program ?? "", d.label, d.due_on, d.cost, null, rows);
  }
  const ours = new Set(out.map((c) => `${c.program.toLowerCase()}|${c.due}`));
  for (const l of a.listed) {
    if (ours.has(`${l.program.toLowerCase()}|${l.due}`)) continue;
    add(l.program, l.label, l.due, l.cost, l.slug, a.rows.filter((r) => same(r.program, l.program)));
  }
  return out.sort((x, y) => x.due.localeCompare(y.due) || x.program.localeCompare(y.program));
}
