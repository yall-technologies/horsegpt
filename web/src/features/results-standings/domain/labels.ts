// Plain words and checks for published results (phone-safe, no server imports).
import type { Kind, Src } from "./published-types";
import { ORDINAL } from "../config/limits.ts";

export const isSrc = (s: string | undefined): s is Src => s === "equine" || s === "barrel" || s === "prca";
export const isKind = (s: string | undefined): s is Kind => s === "horse" || s === "rider";

// Plain words for the gap between PRCA's official total and the rodeo results we hold.
export function prcaGapLabel(official: number, ours: number, usd: (n: number) => string): string {
  const d = Math.round((official - ours) * 100) / 100;
  if (d === 0) return "Matches the official total to the penny";
  return d > 0 ? `${usd(d)} less than official` : `${usd(-d)} more than official`;
}
// Human labels for standings boards (prca_gb = PRCA barrel racing world standings, eq_reining = reining money by year...).
// group is an item key of the database list "board_groups" (its label and order are edited in the Results studio).
export const PRCA_EVENT: Record<string, string> = {
  aa: "All-around", bb: "Bareback riding", br: "Bull riding", gb: "Barrel racing", lb: "Breakaway roping", sb: "Saddle bronc riding",
  sr: "Steer roping", sw: "Steer wrestling", td: "Tie-down roping", tr: "Team roping",
};
export function boardLabel(board: string, names: Record<string, string> = {}): { title: string; group: string; note: string } {
  if (board.startsWith("prca_")) {
    const ev = PRCA_EVENT[board.slice("prca_".length)] ?? board.slice("prca_".length).toUpperCase();
    return { title: `PRCA ${ev}`, group: "rodeo", note: "PRCA world standings as published (the official totals), money won in the season. Under each name we show the PRCA rodeo results we hold for that season and how far they are from the official total. PRCA counts some money its public results don't show, so the two can differ." };
  }
  if (board === "wpra_barrels") return { title: "WPRA barrel racing", group: "rodeo", note: "WPRA world standings: money won at WPRA rodeos in the season (Oct 1 to Sep 30, NFR counts to the season it ends). Where WPRA publishes its standings we show its figure." };
  if (board === "barrel_horses") return { title: "Barrel horses", group: "barrel_racing", note: "Money won per horse in the season (Oct 1 to Sep 30, NFR counts to the season it ends) across every barrel source we hold. A run listed by two sources counts once." };
  if (board.startsWith("eq_")) {
    const id = board.slice("eq_".length);
    const name = names[id] ?? id.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());
    return { title: name, group: "by_discipline", note: `Money won per horse in ${name.toLowerCase()} in the year, from published results.` };
  }
  return { title: board, group: "other", note: "" };
}

export function placeLabel(place: string | null): string {
  if (!place) return "Ran";
  const n = Number(place);
  if (!Number.isInteger(n) || n <= 0) return place;
  const s = n % 100 >= ORDINAL.teenFirst && n % 100 <= ORDINAL.teenLast ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % ORDINAL.base] ?? "th";
  return `${n}${s}`;
}
