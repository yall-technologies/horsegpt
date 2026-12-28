import { dueWords, longDate } from "@/lib/care-dates";
import type { Horse } from "./types";

const LAST = "9999";
/** Due first (longest overdue at the top), horses with no next day after, by name. */
export const dueFirst = (horses: readonly Horse[]): Horse[] =>
  [...horses].sort((a, b) => (a.next_on ?? LAST).localeCompare(b.next_on ?? LAST) || a.name.localeCompare(b.name));

export function findHorses(horses: readonly Horse[], words: string): Horse[] {
  const q = words.trim().toLowerCase();
  return q ? horses.filter((h) => [h.name, h.person, h.place].some((v) => v?.toLowerCase().includes(q))) : [...horses];
}

export const lastNext = (h: Horse, today: string): string =>
  [h.last_on ? `Last seen ${longDate(h.last_on)}` : "Not seen yet", h.next_on ? `Due ${longDate(h.next_on)} (${dueWords(h.next_on, today).toLowerCase()})` : "No next day set"].join(". ");

export const horseChoices = (horses: readonly Horse[], keep?: string) =>
  horses.filter((h) => !h.archived || h.id === keep).map((h) => ({ code: h.id, name: h.person ? `${h.name} (${h.person})` : h.name }));
