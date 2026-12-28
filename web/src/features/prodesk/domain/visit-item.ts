import type { StopStatus } from "./types";

/** What waits on the phone. The id is the one the database uses to ignore a repeat. */
export type VisitItem = { kind: "visit"; id: string; at: string; label: string; page: string; visit: string; finish: boolean; p: VisitFields };
export type StopItem = { kind: "stop"; id: string; at: string; label: string; stop: string; status: StopStatus | "gone" };
export type SortItem = { kind: "sort"; id: string; at: string; label: string; page: string; day: string; ids: string[] };
export type Waiting = VisitItem | StopItem | SortItem;
/** One that the server turned down stays on the phone with the reason, until its words are sent again or cleared. */
export type Kept = Waiting & { refused?: string };
export type Answer = { state: "ok" | "refused" | "later"; message: string };

export type VisitFields = { horse_id: string; visited_on: string; stop_id: string | null; owner_said: string; found: string; means: string; plan: string; work: string[]; charge_cents: number | null; next_on: string };
/** Said when somebody else, or nobody, is signed in: the work belongs to the member who wrote it. */
export const OTHER_LOGIN = "Saved on this phone. It sends when the person who wrote it signs in here again.";
export const NOTE_KEYS = ["owner_said", "found", "means", "plan"] as const;
export type NoteKey = (typeof NOTE_KEYS)[number];
export type Notes = Record<NoteKey, string>;
export const NOTE_LABELS: Notes = { owner_said: "What the owner said", found: "What was found", means: "What it means", plan: "What's next" };
