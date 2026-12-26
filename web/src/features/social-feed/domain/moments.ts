import type { Moment } from "../data/moments";

const years = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;
/** What to say about a moment, and the words a post about it starts with. */
export function momentWords(m: Moment): { title: string; post: string } {
  switch (m.kind) {
    case "foal": return { title: `${m.name} was just foaled`, post: `Meet ${m.name}.` };
    case "horse": return { title: `${m.name} is new in your barn`, post: `${m.name} came home.` };
    case "birthday": return { title: `${m.name} turns ${m.years} today`, post: `Happy birthday, ${m.name}. ${years(m.years)} old today.` };
    case "friends": return { title: `Friends with ${m.name} for ${years(m.years)}`, post: `${years(m.years)} of friendship with ${m.name}.` };
  }
}
export const momentLink = (m: Moment) => `/feed/new?text=${encodeURIComponent(momentWords(m).post)}${m.kind === "friends" ? "" : `&horse=${m.ref}`}`;
