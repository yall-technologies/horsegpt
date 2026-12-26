// A season's recap: runs, money and fees, by horse. A rodeo season is named for the year it ends in, as WPRA and PRCA do.
import { bestPlace, didRun, gotPaid, moneyOf, type RecordLine } from "./lines.ts";
import { runGroups } from "../../../../lib/same-run.ts";

export type SeasonKind = "rodeo" | "calendar";
export type HorseSeason = { name: string; runs: number; won: number; paid: number; money: number };
export type Season = { runs: number; won: number; paid: number; money: number; shows: number; horses: HorseSeason[] };
const YEAR_END = 4;
const MONTH_FROM = 5;
const MONTH_TO = 7;

export function seasonOf(day: string | null, kind: SeasonKind, startMonth: number): number | null {
  const [year, month] = [Number(day?.slice(0, YEAR_END)), Number(day?.slice(MONTH_FROM, MONTH_TO))];
  if (!year || !month) return null;
  return kind === "rodeo" && startMonth > 1 && month >= startMonth ? year + 1 : year;
}

export function seasonRecap(lines: RecordLine[]): Season {
  const runs = runGroups(lines.filter(didRun));
  const count = (rs: RecordLine[][]) => ({ runs: rs.length, won: rs.filter((r) => bestPlace(r) === 1).length, paid: rs.filter((r) => r.some(gotPaid)).length, money: moneyOf(rs.flat()) });
  const byHorse = Map.groupBy(runs, (r) => r[0]?.horse ?? "Horse not named");
  return {
    ...count(runs), money: moneyOf(lines), shows: new Set(lines.map((l) => `${l.event_src}|${l.event_ref ?? l.event_name}`)).size,
    horses: [...byHorse].map(([name, rs]) => ({ name, ...count(rs) })).sort((a, b) => b.money - a.money || b.runs - a.runs),
  };
}
