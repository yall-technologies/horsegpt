import "server-only";
import { csvLine, raw } from "../../../../lib/expense-csv.ts";
import { RACES_READ } from "../config/limits";
import { allMyPicks } from "../data/all-my-picks";
import { myScores } from "../data/me";
import { racesByIds } from "../data/races";
import { runnerNames } from "../data/runner-names";
import { raceName, type Race } from "../domain/race";

const HEAD = ["Date", "Race", "Winner pick", "First or second pick", "Top three pick", "First in order", "Second in order", "Points"];

async function allRaces(ids: string[]): Promise<Race[] | null> {
  const out: Race[] = [];
  for (let i = 0; i < ids.length; i += RACES_READ) {
    const r = await racesByIds(ids.slice(i, i + RACES_READ));
    if (r.state !== "ok") return null;
    out.push(...r.rows);
  }
  return out;
}

/** My picks as a spreadsheet file, newest day first. Null when they didn't load. csvLine keeps a spreadsheet from running text as a formula. */
export async function myPicksCsv(): Promise<string | null> {
  const [picks, scores] = await Promise.all([allMyPicks(), myScores()]);
  if (picks.state !== "ok" || scores.state !== "ok") return null;
  const races = await allRaces([...new Set(picks.rows.map((p) => p.card_id))]);
  if (!races) return null;
  const { names, state } = await runnerNames(picks.rows.flatMap((p) => [p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second]));
  if (state !== "ok") return null;
  const points = new Map(scores.rows.map((s) => [s.card_id, s.points]));
  const horse = (id: string | null) => (id ? names.get(id) ?? "A horse no longer listed" : "");
  const lines = picks.rows.flatMap((p) => {
    const race = races.find((r) => r.id === p.card_id);
    return race ? [{ p, race }] : [];
  }).sort((a, b) => b.race.race_date.localeCompare(a.race.race_date) || a.race.race_no - b.race.race_no)
    .map(({ p, race }) => {
      const n = points.get(p.card_id);
      return csvLine([race.race_date, raceName(race), horse(p.win_entry), horse(p.place_entry), horse(p.show_entry), horse(p.exacta_first), horse(p.exacta_second), n == null ? "" : raw(String(n))]);
    });
  return `${[csvLine(HEAD), ...lines].join("\r\n")}\r\n`;
}
