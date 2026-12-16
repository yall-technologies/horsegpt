import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows, type Loaded } from "./safe";
import type { PersonRow } from "@/components/people/people-list";

// NEW (backend thread): horsegpt.profile_people(p_profile uuid) -> setof {id, name, kind, roles text[], slug, confirmed}
export async function getProfilePeople(profileId: string): Promise<Loaded<PersonRow>> {
  const sb = await supabaseServer();
  return loadRows<PersonRow>(sb.rpc("profile_people", { p_profile: profileId }));
}

// NEW (backend thread): horsegpt.profile_follow_state(p_profile uuid) -> boolean (am I following?)
export async function getFollowing(profileId: string): Promise<{ following: boolean; open: boolean }> {
  const sb = await supabaseServer();
  const res = await loadRows<boolean>(sb.rpc("profile_follow_state", { p_profile: profileId }));
  return { following: res.rows[0] === true, open: res.state === "ok" };
}
