import "server-only";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { CENTS } from "../config/limits";
import { rightsTo, stockBarns, type Rights } from "../data/barns";
import { allAnimals, allCosts, allHerds, herdMembers, onHold } from "../data/stock";
import { toCsv, type CsvCell } from "../domain/csv";
import { total } from "../domain/money";
import { holdUntil } from "../domain/ready";
import type { Animal } from "../domain/types";
import { byTag, kindOf, sexOf, statusOf, usedFor } from "../domain/words";

const HEADINGS = ["Tag", "Name", "Official ID", "Type", "Sex", "Used for", "Breed", "Color", "Born", "Weight (lb)", "Status", "Status date", "Status note", "For sale", "Herds", "Barn",
  "Sire", "Dam", "Bought on", "Bought from", "Most runs a day", "Notes", "Total spent (dollars)", "Hold through"];
const UNREADABLE = 503;

/** Every animal the member can see, as a file for a spreadsheet. Money and medicine only where they may see them. */
export async function stockCsvGet(): Promise<Response> {
  const today = todayIn(await getTz());
  const [animals, herds, members, costs, care, barns] = await Promise.all([allAnimals(), allHerds(), herdMembers(), allCosts(), onHold(today), stockBarns()]);
  if ([animals, herds, members, costs, care].some((r) => r.failed)) return new Response("Your stock can't be read right now. Try again in a minute.", { status: UNREADABLE, headers: { "Cache-Control": "private, no-store" } });
  const rights = new Map<string, Rights>();
  const key = (a: Animal) => `${a.owner_id}|${a.barn_id ?? ""}`;
  for (const a of animals.rows) if (!rights.has(key(a))) rights.set(key(a), await rightsTo(a, barns));
  const byId = new Map(animals.rows.map((a) => [a.id, a]));
  const herdName = new Map(herds.rows.map((h) => [h.id, h.name]));
  const rows = [...animals.rows].sort(byTag).map((a): CsvCell[] => {
    const may = rights.get(key(a));
    const parent = (id: string | null, typed: string | null) => (id ? byId.get(id)?.tag ?? typed : typed);
    return [
      a.tag, a.name, a.official_id, kindOf(a), sexOf(a), usedFor(a), a.breed, a.color, a.born_on, a.weight_lb, statusOf(a), a.status_on, a.status_note, a.for_sale ? "Yes" : "No",
      members.rows.filter((m) => m.stock_id === a.id).map((m) => herdName.get(m.herd_id)).filter(Boolean).join("; "), barns.find((b) => b.id === a.barn_id)?.name,
      parent(a.sire_id, a.sire_name), parent(a.dam_id, a.dam_name), a.bought_on, a.bought_from, a.max_runs_per_day, a.notes,
      may?.money ? total(costs.rows.filter((c) => c.stock_id === a.id)).spent / CENTS : null,
      may?.health ? holdUntil(care.rows.filter((c) => c.stock_id === a.id), today) : "Not shared",
    ];
  });
  return new Response(`\uFEFF${toCsv([HEADINGS, ...rows])}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="my-stock.csv"', "Cache-Control": "private, no-store" },
  });
}
