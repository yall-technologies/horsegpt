import "server-only";
import { cache } from "react";
import { listHorses } from "@/lib/data/care";
import { myHorseGroups } from "@/lib/data/horse-groups";
import { getTz } from "@core/config/tz";
import { db, notBuiltYet } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { callNames } from "../domain/call-names";
import { savePayload, type AlertPlan, type ItemValue } from "../domain/item-form";
import { UUID_RX } from "./calendar-types";
import { refused, SIGN_IN, type Failed } from "./hg-error";
import { reminderTypes } from "./type-list";
import { toDetail, type FormChoices, type ItemDetail, type ItemRow } from "./item-types";

export type SaveScope = "all" | "from" | "one";

/** One item, on the date asked for or the one that matters now. null: no such item for this member. */
export const loadItem = cache(async (id: string, at: string | null): Promise<{ item: ItemDetail | null; failed: boolean }> => {
  const { sb, userId } = await db();
  if (!userId || !UUID_RX.test(id)) return { item: null, failed: false };
  const when = at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : null;
  const { data, error } = await sb.rpc("calendar_item", { p_event: id, p_at: when });
  if (error) {
    console.error("[today] calendar_item:", error.message);
    return { item: null, failed: !notBuiltYet(error) };
  }
  return { item: data ? toDetail(data as ItemRow) : null, failed: false };
});

/** What the add and change form can pick: my horses alone or by group, Admin's reminder types, and the barns I can put a date on with the people there. */
export const formChoices = cache(async (): Promise<FormChoices> => {
  const { sb } = await db();
  const [horses, types, groups, barns] = await Promise.all([listHorses(), reminderTypes(), myHorseGroups(), loadRows<{ barn_id: string; name: string; can_edit: boolean }>(sb.rpc("my_barns"))]);
  const canAdd = barns.rows.filter((b) => b.can_edit);
  const teams = await Promise.all(canAdd.map((b) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("barn_team", { p_barn: b.barn_id }))));
  return {
    horses: [...callNames(horses.rows)].map(([id, name]) => ({ id, name })), types, groups,
    barns: canAdd.map((b, i) => ({ id: b.barn_id, name: b.name, people: (teams[i]?.rows ?? []).map((m) => ({ id: m.user_id, name: m.display_name })) })),
  };
});

/** Sets the member's alerts on an item, and the same ones for the people doing it when asked. */
export async function setAlerts(id: string, a: AlertPlan, people: string[]): Promise<{ ok: true } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("calendar_alerts_set", { p_event: id, p_minutes: a.minutes, p_channels: a.channels, p_until_done: a.untilDone, p_people: a.people ? people : [] });
  return error ? refused(error, "alerts") : { ok: true };
}

/** Changes an item everywhere, from one day on, or for one day. Returns the item that now holds that day. */
export async function saveItem(id: string, at: string, scope: SaveScope, v: ItemValue): Promise<{ ok: true; id: string } | Failed> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("calendar_save", { p_event: id, p_at: at, p_scope: scope, p_new: savePayload(v, await getTz()) });
  return error || !data ? refused(error, "change item") : { ok: true, id: String(data) };
}
