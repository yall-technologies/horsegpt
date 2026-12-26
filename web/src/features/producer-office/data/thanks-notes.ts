import "server-only";
import { readRows } from "./call";

export type ThanksNote = { id: string; who: string | null; body: string; hidden: boolean; created_at: string };
export const thanksNotes = (eventId: string) => readRows<ThanksNote>("event_thanks_list", { p_event: eventId });
