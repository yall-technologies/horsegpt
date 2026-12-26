import "server-only";
import { cache } from "react";
import { liveText, type TextSetting } from "@core/policy/live";
import { barnTeam } from "@/lib/data/barn-team";
import { asOptions, readList, type ListRow } from "../domain/lists";
import type { Option, OptionKey, Options } from "../domain/spec";
import { ask } from "./call";
import { barnHorses } from "./horses";
import { barnRows } from "./rows";

const LISTS = {
  siteKinds: "barn_site_kinds", areaKinds: "barn_area_kinds", pinKinds: "barn_pin_kinds", titles: "barn_role_titles", duties: "barn_duty_kinds",
  toolKinds: "barn_equipment_kinds", requestKinds: "barn_request_kinds", fieldJobs: "barn_field_jobs", operations: "barn_operation_types", feedUnits: "barn_feed_units",
  checklistKinds: "barn_checklist_kinds",
} as const satisfies Partial<Record<OptionKey, TextSetting>>;
export type ListKey = keyof typeof LISTS;
export const listOf = cache(async (key: ListKey): Promise<ListRow[]> => readList(await liveText(LISTS[key])));

const named = (rows: { id: string; name: string }[]): Option[] => rows.map((r) => ({ value: r.id, label: r.name }));
const names = (table: string) => async (barn: string) => named((await barnRows<{ id: string; name: string }>(table, "id,name", barn, { order: "name" })).rows);
const team = (keep: (role: string) => boolean) => async (barn: string) => (await barnTeam(barn)).rows.filter((t) => keep(t.role)).map((t) => ({ value: t.user_id, label: t.display_name }));
const FROM_BARN = {
  people: team((role) => role !== "client"),
  clients: team((role) => role === "client"),
  horses: async (barn: string) => named(await barnHorses(barn)),
  places: names("barn_places"), sites: names("barn_sites"), tools: names("equipment"), stock: names("inventory_items"),
  bookable: async (barn: string) => named((await ask<{ id: string; name: string }>("barn_bookable", { p_barn: barn })).rows),
} as const;
const isList = (k: OptionKey): k is ListKey => Object.hasOwn(LISTS, k);
const isBarn = (k: OptionKey): k is keyof typeof FROM_BARN => Object.hasOwn(FROM_BARN, k);

/** The pick lists one screen needs, read together. */
export async function optionsFor<K extends OptionKey>(barn: string, keys: readonly K[]): Promise<Options & Record<K, Option[]>> {
  const pairs = await Promise.all(keys.map(async (k): Promise<[K, Option[]]> => [k, isList(k) ? asOptions(await listOf(k)) : isBarn(k) ? await FROM_BARN[k](barn) : []]));
  return Object.fromEntries(pairs) as Options & Record<K, Option[]>;
}
