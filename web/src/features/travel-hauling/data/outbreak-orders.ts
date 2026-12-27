import "server-only";
import type { OutbreakOrder } from "../domain/outbreak";
import type { OrderValues } from "../domain/outbreak-form";
import { readRows, save } from "./call";

type Row = {
  id: string; state: string; disease: string; from_states: string[]; next_door: boolean; certificate_days: number | null; words: string; zone_words: string | null;
  source_name: string; source_url: string; checked_on: string; ends_on: string | null; active: boolean;
};
const COLS = "id,state,disease,from_states,next_door,certificate_days,words,zone_words,source_name,source_url,checked_on,ends_on,active";

/** Every outbreak order, also the ones for states off the trip: they say where the disease is. */
export async function outbreakOrders(): Promise<{ orders: OutbreakOrder[]; failed: boolean }> {
  const r = await readRows<Row>("outbreakOrders", (sb) => sb.from("horse_outbreak_orders").select(COLS).order("state").order("next_door"));
  return { failed: r.failed, orders: r.rows.map((x) => ({
    id: x.id, state: x.state, disease: x.disease, fromStates: x.from_states, nextDoor: x.next_door, certificateDays: x.certificate_days, words: x.words, zoneWords: x.zone_words,
    sourceName: x.source_name, sourceUrl: x.source_url, checkedOn: x.checked_on, endsOn: x.ends_on, active: x.active,
  })) };
}

export const saveOutbreakOrder = (id: string | null, order: OrderValues) => save("saveOutbreakOrder", (sb) => sb.rpc("horse_outbreak_order_save", { p_id: id, p: order }));
