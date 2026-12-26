"use server";
import { findMembers } from "@/lib/data/profiles";

const LEAST_LETTERS = 2, MOST_LETTERS = 80, MOST_HITS = 8;

/** The member search for the watch team. The picker's chosen value is the member's id, which the team is saved by. */
export async function findWatchPeople(q: string) {
  const term = q.trim().slice(0, MOST_LETTERS);
  if (term.length < LEAST_LETTERS) return { hits: [] };
  const members = await findMembers(term);
  if (members.state === "error") return { hits: [], error: "Search didn't work. Check your signal and try again." };
  return { hits: members.rows.slice(0, MOST_HITS).map((m) => ({ handle: m.user_id, name: m.display_name, place: [m.city, m.residence_state].filter(Boolean).join(", ") })) };
}
