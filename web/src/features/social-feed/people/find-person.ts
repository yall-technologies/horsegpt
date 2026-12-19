"use server";
import { findMembers } from "../pages/profiles-data";

export type PersonHit = { handle: string; name: string; place: string };

const TERM_MAX = 80; // format ceiling on a typed name, not a business limit
const MIN_CHARS = 2;
const HITS_SHOWN = 8;

// Find a member by name as the person types (any member). Used by every person picker in the app.
export async function findPerson(q: string): Promise<{ hits: PersonHit[]; error?: string }> {
  const term = q.trim().slice(0, TERM_MAX);
  if (term.length < MIN_CHARS) return { hits: [] };
  const members = await findMembers(term);
  if (members.state === "error") return { hits: [], error: "Search didn't work. Check your signal and try again." };
  return { hits: members.rows.filter((m) => m.handle).slice(0, HITS_SHOWN).map((m) => ({ handle: m.handle as string, name: m.display_name, place: [m.city, m.residence_state].filter(Boolean).join(", ") })) };
}
