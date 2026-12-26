import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type ShowClass = {
  class_id: string; event_id: string; event_name: string; slug: string; city: string | null; state: string | null; starts_on: string;
  class_name: string; discipline: string; starts_at: string | null; entries: number; card_id: string | null;
};
/** Classes at shows on HorseGPT that members can pick in: public, at least two horses entered, not started. */
export const showClasses = async (eventId?: string) => loadRows<ShowClass>((await db()).sb.rpc("race_show_classes", { p_event: eventId ?? null }));
