import "server-only";
import { startOfWeek } from "@/lib/care-dates";
import { lowStock } from "@/lib/data/barn";
import { barnScope } from "@/lib/data/barn-scope";
import { listShifts, roundOverview } from "@/lib/data/barn-deep";
import { barnChores, onToday } from "./chores";
import { careSheets } from "./horse-cards";
import { barnRows } from "./rows";
import { turnoutDay } from "./turnout";
import { barnSky } from "./weather";

type Repair = { id: string; title: string; priority: number; due_on: string | null };
const NOW = 1;

/** One read of everything the whiteboard shows. */
export async function whiteboard(barn: string, today: string, tz: string) {
  const scope = await barnScope(barn);
  const [sheets, chores, shifts, turnout, repairs, low, rounds, sky] = await Promise.all([
    careSheets(barn, today), barnChores(barn, tz), listShifts(barn, startOfWeek(today)), turnoutDay(barn, today),
    barnRows<Repair>("barn_repairs", "id,title,priority,due_on", barn, { to: { priority: String(NOW) }, order: "due_on" , eq: { done_at: null } }), lowStock(scope), roundOverview(today, scope), barnSky(barn, today),
  ]);
  return {
    sheets, turnout, sky, missed: rounds.missed, low: low.rows, urgent: repairs.rows,
    chores: chores.rows.filter((c) => onToday(c, today)), shifts: shifts.rows.filter((s) => s.date === today),
  };
}
