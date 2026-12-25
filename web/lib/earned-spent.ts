// What the horses earned in a year against what they cost, for the year-end report and its file. Pure.
// Sorts what is on file. It is not tax advice, and it never fills in earnings nobody recorded.
import { csvLine, money, raw } from "./expense-csv.ts";

/** winnings null means nothing is on file, which is not the same as zero. */
export type Earned = { winnings: number | null; winningsRuns: number; board: number; other: number };
export type EarnedLine = { name: string; cents: number };
export type EarnedSpent = { lines: EarnedLine[]; earned: number; spent: number; net: number; noWinnings: boolean };

export function earnedAgainstSpent(parts: Iterable<Earned>, spent: number): EarnedSpent {
  let winnings = 0, runs = 0, board = 0, other = 0, noWinnings = true;
  for (const p of parts) {
    if (p.winnings !== null) { noWinnings = false; winnings += p.winnings; runs += p.winningsRuns; }
    board += p.board;
    other += p.other;
  }
  const lines = [
    { name: `Winnings (${runs} ${runs === 1 ? "run" : "runs"})`, cents: winnings },
    { name: "Board and lease paid to you", cents: board },
    { name: "Other paid invoices", cents: other },
  ].filter((l) => l.cents > 0);
  const earned = winnings + board + other;
  return { lines, earned, spent, net: earned - spent, noWinnings };
}

/** The total on the 1099 forms a person got, set beside what the app holds. */
export function formsGap(formsCents: number, earnedCents: number): { kind: "same" | "forms_more" | "app_more"; cents: number } {
  const gap = formsCents - earnedCents;
  return { kind: gap === 0 ? "same" : gap > 0 ? "forms_more" : "app_more", cents: Math.abs(gap) };
}

export function earnedSpentCsv(year: string, s: EarnedSpent): string {
  const rows = [...s.lines.map((l) => [l.name, l.cents] as const), [`Earned in ${year}`, s.earned] as const, [`Spent in ${year}`, -s.spent] as const, ["Left after costs", s.net] as const];
  return `${["", csvLine(["Earned against spent", "Amount"]), ...rows.map(([name, cents]) => csvLine([name, raw(money(cents))]))].join("\r\n")}\r\n`;
}
