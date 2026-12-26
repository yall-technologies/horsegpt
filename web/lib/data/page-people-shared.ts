import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Access, Line, PageKind, Role } from "@/lib/people";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

export type PageRef = { kind: PageKind; ref: string };
export type NeedsItem = {
  id: string; kind: "invite" | "business_invite" | "share_change" | "parent" | "access_request" | "sale" | "business_link";
  page_kind: PageKind; page_ref: string; page_name: string; from_name: string | null; subject_name: string | null; for_name: string | null;
  role: Role | null; access: Access | null; share_pct: number | null; message: string | null; answer_by: string | null;
};
// ---------------------------------------------------------------- word maps
export const TIE_ROLE_IN: Record<string, Role> = {
  owner: "owner", co_owner: "owner", lessor: "owner", standing_location: "stands_at", barn_manager: "manager", media_manager: "staff", vet: "care_provider", care: "care_provider",
};
export const tieRoleToRole = (r: string) => (TIE_ROLE_IN[r] ?? r) as Role;
export const TEAM_ROLE_IN: Record<string, Role> = { owner: "owner", admin: "manager", staff: "staff", client: "client", vet: "care_provider", viewer: "client" };
export const TEAM_ACCESS: Record<string, Access> = { owner: "Full owner", admin: "Can edit", staff: "Can add records", vet: "Can add records", client: "Can view", viewer: "Can view" };
export function tieAccess(role: string, permission: string, canAdd = false): Access {
  if (permission === "manage") return role === "owner" || role === "co_owner" ? "Full owner" : "Can edit";
  if (permission === "edit") return "Can edit";
  return canAdd ? "Can add records" : "Can view";
}
export const TIE_STATUS: Record<string, Line["status"]> = { pending: "invited", active: "active", declined: "declined", ended: "ended" };
export function confidence(source: string, status: string): Line["confidence"] {
  if (source === "admin") return "verified";
  if (source === "registry" || source === "upload") return "papers_on_file";
  return status === "pending" ? "claimed" : "confirmed";
}
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------- shared helpers
export async function me(): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  return data.user?.id ?? null;
}

// Member names (as each member chose to show them) and member numbers.
export async function memberCards(ids: (string | null | undefined)[]): Promise<Map<string, { name: string; member_no: number | null }>> {
  const sb = await supabaseServer();
  const out = new Map<string, { name: string; member_no: number | null }>();
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))].slice(0, 100);
  await Promise.all(list.map(async (id) => {
    const r = await loadRows<{ display_name: string; member_no: number }>(sb.rpc("member_card", { p_user: id }));
    if (r.rows[0]) out.set(id, { name: r.rows[0].display_name, member_no: r.rows[0].member_no });
  }));
  return out;
}

// A horse page address ("a-<uuid>" or a registry id) -> the HorseGPT horse id, when the horse has a page.
export async function animalIdOf(ref: string): Promise<{ id: string | null; state: Loaded<unknown>["state"] }> {
  const m = /^a-([0-9a-f-]{36})$/i.exec(ref);
  if (m && UUID.test((m[1] ?? ""))) return { id: (m[1] ?? ""), state: "ok" };
  if (UUID.test(ref)) return { id: ref, state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<{ animal_id: string }>(sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).limit(1));
  return { id: r.rows[0]?.animal_id ?? null, state: r.state };
}

export type TieRow = { id: string; animal_id: string; party_user_id: string | null; party_profile_id: string | null; party_name: string | null; role: string; permission: string;
  status: string; start_date: string | null; end_date: string | null; source: string; created_by: string | null; created_at: string; responded_at: string | null;
  share_pct: number | string | null; joint_no_split: boolean; is_primary: boolean; can_add_records: boolean; request_note: string | null };
export const TIE_COLS = "id,animal_id,party_user_id,party_profile_id,party_name,role,permission,status,start_date,end_date,source,created_by,created_at,responded_at,share_pct,joint_no_split,is_primary,can_add_records,request_note";

export async function horseTies(animalId: string, statuses: string[]): Promise<Loaded<TieRow>> {
  const sb = await supabaseServer();
  return loadRows<TieRow>(sb.from("animal_ties").select(TIE_COLS).eq("animal_id", animalId).in("status", statuses).order("created_at").limit(300));
}

export async function pageNames(ids: (string | null)[]) {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!list.length) return new Map<string, { name: string; slug: string }>();
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; name: string; slug: string }>(sb.from("profiles").select("id,name,slug").in("id", list));
  return new Map(r.rows.map((p) => [p.id, { name: p.name, slug: p.slug }]));
}

export type TeamRow = { user_id: string; member_no: number | null; display_name: string; role: string; status: string; created_at: string };
// team_list answers only to the page's team and admins; anyone else just sees no team.
export async function teamOf(profileId: string): Promise<Loaded<TeamRow>> {
  const sb = await supabaseServer();
  try {
    const { data, error } = await sb.rpc("team_list", { p_profile: profileId });
    if (error) {
      if (error.code === "42501") return { rows: [], state: "ok" };
      return { rows: [], state: isMissing(error) ? "missing" : "error" };
    }
    return { rows: (data ?? []) as TeamRow[], state: "ok" };
  } catch {
    return { rows: [], state: "error" };
  }
}
