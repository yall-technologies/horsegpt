// W36 (RS-37, R22): rounds, the average, projected pay, time needed to cash, and top money at one event. Pure and
// worked out on read from the live board lines and the producer's pay table; nothing here is stored. Projected
// pay is always labelled projected and hidden when the pay table is missing (ST-108); a tie at the cash line
// names every tied time plainly (ST-109).
import type { BoardLine } from "./live-board.ts";

export type PayDivision = { class_id: string; division: string; sort: number; cutoff_seconds: number | null;
  purse_cents: number | null; payout_pcts: number[] };
export type AverageRow = { rider: string; horse: string | null; gos: number; total: number; place: number };
export type CashLine = { division: string; paid: number; time: number | null; tied: number; filled: boolean };
export type MoneyRow = { rider: string; cents: number };

const who = (l: BoardLine) => `${(l.rider ?? "").toLowerCase()}|${(l.horse ?? "").toLowerCase()}`;
const PERCENT = 100;

// The average: total time over every go-round, ranked among those who ran every go so far (ties share a place).
export function averageOf(lines: BoardLine[]): AverageRow[] {
  const gos = new Set(lines.map((l) => l.goRound)).size;
  const by = new Map<string, { rider: string; horse: string | null; times: Map<number, number> }>();
  for (const l of lines) {
    if (l.time == null || l.time <= 0) continue;
    const k = who(l);
    const r = by.get(k) ?? { rider: l.rider ?? "Rider not listed", horse: l.horse, times: new Map<number, number>() };
    r.times.set(l.goRound, l.time);
    by.set(k, r);
  }
  const rows = [...by.values()].filter((r) => r.times.size === gos)
    .map((r) => ({ rider: r.rider, horse: r.horse, gos, total: [...r.times.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => a.total - b.total);
  return rows.map((r) => ({ ...r, place: rows.findIndex((x) => x.total === r.total) + 1 }));
}

// Projected pay for each paid place of one division, or null when the pay table is missing (hidden, not guessed).
export function projectedPay(d: PayDivision): number[] | null {
  if (d.purse_cents == null || d.purse_cents <= 0 || !d.payout_pcts.length) return null;
  return d.payout_pcts.map((p) => Math.floor((d.purse_cents! * p) / PERCENT));
}

// The time to beat to cash in each division: the slowest time still inside the paid places among runs in that
// division so far. Until the paid places fill, any time in the division cashes so far.
export function cashLines(lines: BoardLine[], divisions: PayDivision[]): CashLine[] {
  return [...divisions].sort((a, b) => a.sort - b.sort).filter((d) => d.payout_pcts.length).map((d) => {
    const times = lines.filter((l) => (l.division ?? "") === d.division && l.time != null && l.time > 0).map((l) => l.time!).sort((a, b) => a - b);
    const paid = d.payout_pcts.length;
    if (times.length < paid) return { division: d.division, paid, time: null, tied: 0, filled: false };
    const t = times[paid - 1]!;
    return { division: d.division, paid, time: t, tied: times.filter((x) => x === t).length, filled: true };
  });
}

export function cashWords(c: CashLine, decimals: number): string {
  if (!c.filled || c.time == null) return `Any ${c.division} time cashes so far (${c.paid} paid).`;
  const t = c.time.toFixed(decimals);
  return c.tied > 1 ? `Beat ${t} to make the ${c.division} check. ${c.tied} riders are tied at ${t} on the line.` : `Beat ${t} to make the ${c.division} check.`;
}

// Top money earners at this event, from posted money (official and unofficial alike, as posted).
export function topMoney(lines: BoardLine[], limit: number): MoneyRow[] {
  const by = new Map<string, MoneyRow>();
  for (const l of lines) {
    if (!(l.moneyCents > 0)) continue;
    const k = (l.rider ?? "").toLowerCase();
    const r = by.get(k) ?? { rider: l.rider ?? "Rider not listed", cents: 0 };
    r.cents += l.moneyCents;
    by.set(k, r);
  }
  return [...by.values()].sort((a, b) => b.cents - a.cents).slice(0, Math.max(0, limit));
}
