"use server";


const FIND_CHARS = 80;
const FIND_HITS = 8;

export type CoachHit = { handle: string; name: string; place: string };

// Find a member by name as the person types (any member: there is no coach flag yet). Used by every person picker.
export async function findCoaches(q: string): Promise<{ hits: CoachHit[]; error?: string }> {
  const term = q.trim().slice(0, FIND_CHARS);
  if (term.length < 2) return { hits: [] };
  const { findMembers } = await import("@/lib/data/profiles");
  const members = await findMembers(term);
  if (members.state === "error") return { hits: [], error: "Search didn't work. Check your signal and try again." };
  return { hits: members.rows.filter((m) => m.handle).slice(0, FIND_HITS).map((m) => ({ handle: m.handle as string, name: m.display_name, place: [m.city, m.residence_state].filter(Boolean).join(", ") })) };
}
