import "server-only";
import type { Loaded } from "@core/data/db";
import { liveNumbers, liveText, type TextSetting } from "@core/policy/live";
import type { Filters } from "../domain/filters";
import { numbers, readRows } from "./call";

export type Found = {
  id: string; slug: string; name: string; kind: string; disciplines: string[]; starts_on: string; ends_on: string | null; venue: string | null; city: string | null;
  state: string | null; lat: number | null; lng: number | null; entries_open_at: string | null; entries_close_at: string | null; status: string; status_tag: string;
  miles: number | null; added_money_cents: number; producer_name: string | null; source_name: string | null; enter_how: string | null; saved: boolean; entered: boolean;
  classes: number; total: number;
};
export type FindOptions = Filters & { venue?: string; producer?: string; limit?: number; skip?: number };

/** Every event list in the app comes from here, so filters, blocked people and switched-off sources behave the same everywhere. */
export async function findEvents(o: FindOptions): Promise<Loaded<Found> & { total: number }> {
  const r = await readRows<Found>("events_find", { p: o });
  return { ...r, total: r.rows[0]?.total ?? 0, rows: r.rows.map((e) => numbers(e, ["lat", "lng", "miles", "added_money_cents"])) };
}
/** An Admin list setting: choices separated by semicolons. */
export const listSetting = async (key: TextSetting) => (await liveText(key)).split(";").map((x) => x.trim()).filter(Boolean);
export const eventDisciplines = () => listSetting("event_disciplines");
export const finderNumbers = () => liveNumbers(["events_shown", "events_distance_miles", "events_big_money_dollars", "events_closing_soon_hours", "events_here_meters"]);
