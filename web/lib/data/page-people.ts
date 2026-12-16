import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { EMPTY_STATE, type Access, type Line, type PageKind, type PageState, type Role } from "@/lib/people";
import { loadRows, type Loaded } from "./safe";

// Reads for the People screens: shared ownership and roles on horse, farm and business pages.
// Each read returns { rows, state }: state "missing" when the backend piece isn't built yet (screens show their
// empty or "not switched on yet" state), "error" when it exists but failed.
//
// Assumed backend (schema horsegpt; draft tables in project files ownership-roles/people_model.sql, NOT applied):
//   Tables: parties, business_members, page_people, ownership_changes, ownership_change_lines, leases,
//           access_requests, page_disputes, family_links, people_history (insert only).
//   A page is addressed as (p_page_kind 'animal'|'profile', p_page text): for horses the address id
//   ('5447175' registry id or 'a-<uuid>' member horse), for profiles the profile uuid.
//   Read functions (security definer, filtered to what the caller may see; share_pct only for the page's own people, R5):
//     people_lines(p_page_kind text, p_page text) -> setof {id uuid, party_kind 'person'|'business', name, slug, role, detail,
//         share_pct numeric, joint_no_split bool, access, is_primary bool, status, confidence, source, on_horsegpt bool,
//         starts_on date, ends_on date, invite_expires_at timestamptz, is_me bool}
//     people_page_state(p_page_kind text, p_page text) -> {my_access text, my_line_id uuid, claimed bool, frozen bool,
//         lease_open bool, lien_on_file bool, cooldown_until date}
//     people_history(p_page_kind text, p_page text) -> setof {id, at timestamptz, action, actor_name, subject_name, role,
//         share_before numeric, share_after numeric, approved_by text[], has_document bool, note}
//     people_needs_me() -> setof {id uuid, kind 'invite'|'business_invite'|'share_change'|'parent'|'access_request'|'sale',
//         page_kind, page_ref, page_name, from_name, subject_name, for_name, role, access, share_pct, message, answer_by timestamptz}
//     ownership_change_open(p_page_kind text, p_page text) -> setof {change_id, kind, date_of_sale date, status, sold_pct numeric,
//         party_kind, name, side 'seller'|'buyer'|'owner', share_before, share_after, must_sign bool, decision 'yes'|'no'|null}
//     party_search(p_q text) -> setof {party_id uuid, name, kind 'person'|'business', slug, detail}
//     business_horses(p_profile uuid) -> setof {horse_ref, name, call_name, role, status, ends_on date, added_by_name}
//   Write functions are listed in lib/data/people.ts.

export type PageRef = { kind: PageKind; ref: string };

export type HistoryRow = {
  id: string; at: string; action: string; actor_name: string | null; subject_name: string | null; role: Role | null;
  share_before: number | null; share_after: number | null; approved_by: string[] | null; has_document: boolean; note: string | null;
};

export type NeedsItem = {
  id: string; kind: "invite" | "business_invite" | "share_change" | "parent" | "access_request" | "sale";
  page_kind: PageKind; page_ref: string; page_name: string; from_name: string | null; subject_name: string | null; for_name: string | null;
  role: Role | null; access: Access | null; share_pct: number | null; message: string | null; answer_by: string | null;
};

export type ChangeLine = {
  change_id: string; kind: string; date_of_sale: string | null; status: string; sold_pct: number | null;
  party_kind: "person" | "business"; name: string; side: "seller" | "buyer" | "owner";
  share_before: number | null; share_after: number | null; must_sign: boolean; decision: "yes" | "no" | null;
};

export type PartyHit = { party_id: string; name: string; kind: "person" | "business"; slug: string | null; detail: string | null };
export type BusinessHorse = { horse_ref: string; name: string; call_name: string | null; role: Role; status: string; ends_on: string | null; added_by_name: string | null };

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

export async function getLines(page: PageRef): Promise<Loaded<Line>> {
  const sb = await supabaseServer();
  const res = await loadRows<Line>(sb.rpc("people_lines", { p_page_kind: page.kind, p_page: page.ref }));
  return { ...res, rows: res.rows.map((l) => ({ ...l, share_pct: num(l.share_pct) })) };
}

export async function getPageState(page: PageRef): Promise<{ state: PageState; load: Loaded<PageState>["state"] }> {
  const sb = await supabaseServer();
  const res = await loadRows<PageState>(sb.rpc("people_page_state", { p_page_kind: page.kind, p_page: page.ref }));
  return { state: { ...EMPTY_STATE, ...(res.rows[0] ?? {}) }, load: res.state };
}

export async function getHistory(page: PageRef): Promise<Loaded<HistoryRow>> {
  const sb = await supabaseServer();
  const res = await loadRows<HistoryRow>(sb.rpc("people_history", { p_page_kind: page.kind, p_page: page.ref }));
  return { ...res, rows: res.rows.map((h) => ({ ...h, share_before: num(h.share_before), share_after: num(h.share_after) })) };
}

export async function getNeedsMe(): Promise<Loaded<NeedsItem>> {
  const sb = await supabaseServer();
  const res = await loadRows<NeedsItem>(sb.rpc("people_needs_me"));
  return { ...res, rows: res.rows.map((n) => ({ ...n, share_pct: num(n.share_pct) })) };
}

export async function getOpenChange(page: PageRef): Promise<Loaded<ChangeLine>> {
  const sb = await supabaseServer();
  const res = await loadRows<ChangeLine>(sb.rpc("ownership_change_open", { p_page_kind: page.kind, p_page: page.ref }));
  return {
    ...res,
    rows: res.rows.map((c) => ({ ...c, sold_pct: num(c.sold_pct), share_before: num(c.share_before), share_after: num(c.share_after) })),
  };
}

export async function searchParties(q: string): Promise<Loaded<PartyHit>> {
  const term = q.trim().slice(0, 80);
  if (term.length < 2) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<PartyHit>(sb.rpc("party_search", { p_q: term }));
}

export async function getBusinessHorses(profileId: string): Promise<Loaded<BusinessHorse>> {
  const sb = await supabaseServer();
  return loadRows<BusinessHorse>(sb.rpc("business_horses", { p_profile: profileId }));
}

// The profile row behind /profiles/[slug] (existing table horsegpt.profiles).
export type PageProfile = { id: string; slug: string; name: string; kind: string; owner_id: string | null };
export async function getProfileBySlug(slug: string): Promise<{ profile: PageProfile | null; failed: boolean }> {
  const sb = await supabaseServer();
  try {
    const { data, error } = await sb.from("profiles").select("id,slug,name,kind,owner_id").eq("slug", slug.slice(0, 80)).maybeSingle();
    if (error) return { profile: null, failed: true };
    return { profile: (data as PageProfile | null) ?? null, failed: false };
  } catch {
    return { profile: null, failed: true };
  }
}
