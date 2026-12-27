"use server";
import { searchMembers } from "@/lib/data/messages";
import { NAME_MAX } from "../server/trip-people-shared";

const MIN_SEARCH = 2;
export type MembersFound = { people: { id: string; name: string; context: string | null }[]; message: string };
export async function findMembersAction(q: string): Promise<MembersFound> {
  const term = String(q).trim().slice(0, NAME_MAX);
  if (term.length < MIN_SEARCH) return { people: [], message: "Type at least two letters of their name." };
  const r = await searchMembers(term);
  if (r.state !== "ok") return { people: [], message: "Search didn't work. Check your signal and try again." };
  return {
    people: r.rows.map((p) => ({ id: p.user_id, name: p.display_name, context: p.context })),
    message: r.rows.length ? "Pick who you mean." : "Nobody by that name. Check the spelling, or add them as just a name.",
  };
}
