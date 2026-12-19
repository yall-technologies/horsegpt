// Polls, checklists and event cards inside a conversation (BarnLine M18), as the database returns them.
export type PollOption = { id: string; label: string; votes: number; mine: boolean };
export type Poll = { kind: "poll"; multi: boolean; closed: boolean; mine: boolean; voters: number; options: PollOption[] };
export type ChecklistItem = { id: string; label: string; done: boolean; done_by: string | null };
export type Checklist = { kind: "checklist"; items: ChecklistItem[] };
export type EventCard = { kind: "event"; id: string; name: string; starts_on: string | null; ends_on: string | null; place: string };
export type ChatObject = Poll | Checklist | EventCard;

export const OBJECT_KINDS = ["poll", "checklist", "event"] as const;
export type ObjectKind = (typeof OBJECT_KINDS)[number];
// Everything the + sheet can open: the objects above, and a location.
export const NEW_KINDS = [...OBJECT_KINDS, "location"] as const;
export type NewKind = (typeof NEW_KINDS)[number];

const KINDS = new Set<string>(OBJECT_KINDS);
export const isChatObject = (x: unknown): x is ChatObject =>
  typeof x === "object" && x !== null && KINDS.has(String((x as { kind?: unknown }).kind));

// One choice or item per line, blank lines dropped.
export const lines = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean);
