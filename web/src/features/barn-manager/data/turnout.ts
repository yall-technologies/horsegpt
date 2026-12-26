import "server-only";
import { turnoutConflicts, flagsByHorse, groupsOn, type Conflict } from "@/lib/barn-map";
import type { Turnout } from "@/lib/barn-shared";
import { weekday } from "@/lib/care-dates";
import { listTurnout } from "@/lib/data/barn";
import { placesGeo, turnoutFlags } from "@/lib/data/barn-deep";
import { apartWarnings, type ApartPair } from "../domain/apart";
import { barnHorses, type BarnHorse } from "./horses";
import { barnRows } from "./rows";
import { barnRules } from "./rules";

export type Tick = { group_id: string; out_at: string | null; out_by: string | null; in_at: string | null; in_by: string | null; kept_in: string | null };
export type GroupToday = Turnout & { tick: Tick | null; horses: string[]; place: string | null };
export type TurnoutDay = { state: "ok" | "missing" | "error"; groups: GroupToday[]; warnings: Conflict[]; pairs: ApartPair[]; horses: BarnHorse[] };

/** Everything the turnout board says about one day. */
export async function turnoutDay(barn: string, day: string): Promise<TurnoutDay> {
  const [all, ticks, pairs, horses, places, flags, rules] = await Promise.all([
    listTurnout(barn), barnRows<Tick>("turnout_ticks", "group_id,out_at,out_by,in_at,in_by,kept_in", barn, { eq: { on_date: day } }),
    barnRows<ApartPair>("barn_keep_apart", "id,animal_a,animal_b,reason", barn), barnHorses(barn), placesGeo(barn), turnoutFlags(), barnRules(barn),
  ]);
  const name = new Map(horses.map((h) => [h.id, h.name]));
  const place = new Map(places.rows.map((p) => [p.id, p.name]));
  const tick = new Map(ticks.rows.map((t) => [t.group_id, t]));
  const groups = groupsOn(all.rows, weekday(day)) as Turnout[];
  return {
    state: all.state, pairs: pairs.rows, horses,
    groups: groups.map((g) => ({ ...g, tick: tick.get(g.id) ?? null, horses: g.animalIds.flatMap((id) => name.get(id) ?? []), place: g.placeId ? place.get(g.placeId) ?? null : null })),
    warnings: [...turnoutConflicts(groups, places.rows, horses, flagsByHorse(flags)), ...apartWarnings(groups, horses, pairs.rows, rules.mares_apart)],
  };
}
