import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { EMPTY_STATE, type Access, type Line, type PageKind, type PageState, type Role } from "@/lib/people";
import { loadRows, isMissing, type Loaded } from "./safe";

// Reads for the People screens: shared ownership and roles on horse, farm and business pages.
// Each read returns { rows, state }: state "missing" when the backend piece isn't built yet (screens show their
// empty or "not switched on yet" state), "error" when it exists but failed.
//
// Real backend (migrations 20261216120000_horsegpt_horses_results.sql and 20261216140000_horsegpt_profiles_social.sql):
//   Horses: animal_ties (id, animal_id, party_user_id | party_profile_id, role 'owner'|'co_owner'|'breeder'|'rider'|'trainer'|
//       'lessee'|'lessor'|'nominator'|'stallion_manager'|'standing_location'|'lives_at'|'media_manager'|'barn_manager'|'agent'|
//       'other', permission 'view'|'edit'|'manage', status 'pending'|'active'|'declined'|'ended', start_date, end_date,
//       source 'user'|'registry'|'upload'|'admin'|'transfer', visibility, created_by, created_at, responded_at).
//       The owner always has an 'owner' tie (trigger). Writes only through tie_add / tie_respond / tie_end / tie_set_permission.
//     animal_transfers (id, animal_id, kind 'offer'|'claim', from_user, to_user, status, sale_date, note, created_by,
//       created_at, decided_at): the sale / hand-over of the whole horse; animal_transfer_offer / _respond / _cancel.
//     horse_links (animal_id, registry_horse_id): a registry id -> the HorseGPT horse page.
//   Pages (farm, business, organization): the page owner (profiles.owner_id) plus org_members (role 'admin'|'staff'|
//       'client'|'vet'|'viewer', status 'invited'|'active'); team_list(p_profile) for team members and admins;
//       profile_horses(p_profile, p_roles) -> (animal_id, name, role, start_date, end_date).
//   Names: member_card(p_user), member_search(p_q, p_limit), page_search(p_q, p_kinds, p_state, p_limit).
// How the screens' words map (lib/people.ts):
//   access  Full owner = manage (owner or co-owner) | Can edit = edit (or manage for other roles) | Can view = view.
//           "Can add records" has no permission of its own in the backend: it is saved as view.
//   roles   co_owner -> owner, standing_location -> stands_at, barn_manager -> manager, lessor -> owner, media_manager -> staff;
//           team admin -> manager, staff -> staff, client -> client, vet -> care_provider, viewer -> client.
//   ids     a horse line is the tie id; a team line is "t:<profile id>:<user id>"; a search hit is "u:<user id>:<member no>"
//           (member) or "p:<profile id>" (page). Needs-you items are "tie:<id>", "tr:<transfer id>" or "team:<profile id>".
// NOT in the backend: owner shares (percentages) and "joint, no split", one Primary contact, invites by email or name for
//   people not on HorseGPT, leases, liens, disputes that freeze a page, the 7-day cool-down, per-page people history
//   (history is rebuilt from ties and transfers), and requests to join a business page.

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

// ---------------------------------------------------------------- word maps
const TIE_ROLE_IN: Record<string, Role> = {
  owner: "owner", co_owner: "owner", lessor: "owner", standing_location: "stands_at", barn_manager: "manager", media_manager: "staff",
};
export const tieRoleToRole = (r: string) => (TIE_ROLE_IN[r] ?? r) as Role;
const TEAM_ROLE_IN: Record<string, Role> = { owner: "owner", admin: "manager", staff: "staff", client: "client", vet: "care_provider", viewer: "client" };
const TEAM_ACCESS: Record<string, Access> = { owner: "Full owner", admin: "Can edit", staff: "Can add records", vet: "Can add records", client: "Can view", viewer: "Can view" };
function tieAccess(role: string, permission: string): Access {
  if (permission === "manage") return role === "owner" || role === "co_owner" ? "Full owner" : "Can edit";
  return permission === "edit" ? "Can edit" : "Can view";
}
const TIE_STATUS: Record<string, Line["status"]> = { pending: "invited", active: "active", declined: "declined", ended: "ended" };
function confidence(source: string, status: string): Line["confidence"] {
  if (source === "admin") return "verified";
  if (source === "registry" || source === "upload") return "papers_on_file";
  return status === "pending" ? "claimed" : "confirmed";
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------- shared helpers
async function me(): Promise<string | null> {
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
  if (m && UUID.test(m[1])) return { id: m[1], state: "ok" };
  if (UUID.test(ref)) return { id: ref, state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<{ animal_id: string }>(sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).limit(1));
  return { id: r.rows[0]?.animal_id ?? null, state: r.state };
}

type TieRow = { id: string; animal_id: string; party_user_id: string | null; party_profile_id: string | null; role: string; permission: string;
  status: string; start_date: string | null; end_date: string | null; source: string; created_by: string | null; created_at: string; responded_at: string | null };
const TIE_COLS = "id,animal_id,party_user_id,party_profile_id,role,permission,status,start_date,end_date,source,created_by,created_at,responded_at";

async function horseTies(animalId: string, statuses: string[]): Promise<Loaded<TieRow>> {
  const sb = await supabaseServer();
  return loadRows<TieRow>(sb.from("animal_ties").select(TIE_COLS).eq("animal_id", animalId).in("status", statuses).order("created_at").limit(300));
}

async function pageNames(ids: (string | null)[]) {
  const list = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!list.length) return new Map<string, { name: string; slug: string }>();
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; name: string; slug: string }>(sb.from("profiles").select("id,name,slug").in("id", list));
  return new Map(r.rows.map((p) => [p.id, { name: p.name, slug: p.slug }]));
}

type TeamRow = { user_id: string; member_no: number | null; display_name: string; role: string; status: string; created_at: string };
// team_list answers only to the page's team and admins; anyone else just sees no team.
async function teamOf(profileId: string): Promise<Loaded<TeamRow>> {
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

// ---------------------------------------------------------------- reads
export async function getLines(page: PageRef): Promise<Loaded<Line>> {
  const uid = await me();
  if (page.kind === "profile") {
    if (!UUID.test(page.ref)) return { rows: [], state: "ok" };
    const t = await teamOf(page.ref);
    return {
      state: t.state,
      rows: t.rows.map((m): Line => ({
        id: `t:${page.ref}:${m.user_id}`, party_kind: "person", name: m.display_name ?? "Member", slug: null,
        role: TEAM_ROLE_IN[m.role] ?? (m.role as Role), detail: null, share_pct: null, joint_no_split: false,
        access: TEAM_ACCESS[m.role] ?? "Can view", is_primary: m.role === "owner", status: m.status === "invited" ? "invited" : "active",
        confidence: "confirmed", source: null, on_horsegpt: true, starts_on: m.created_at?.slice(0, 10) ?? null, ends_on: null,
        invite_expires_at: null, is_me: m.user_id === uid,
      })),
    };
  }
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const ties = await horseTies(a.id, ["pending", "active"]);
  const [people, pages] = await Promise.all([memberCards(ties.rows.map((t) => t.party_user_id)), pageNames(ties.rows.map((t) => t.party_profile_id))]);
  const myPages = new Set<string>();
  if (uid && ties.rows.some((t) => t.party_profile_id)) {
    const sb = await supabaseServer();
    const mine = await loadRows<{ id: string }>(sb.from("profiles").select("id").eq("owner_id", uid).in("id", ties.rows.map((t) => t.party_profile_id).filter((x): x is string => Boolean(x))));
    for (const p of mine.rows) myPages.add(p.id);
  }
  return {
    state: ties.state,
    rows: ties.rows.map((t): Line => {
      const pg = t.party_profile_id ? pages.get(t.party_profile_id) : undefined;
      return {
        id: t.id, party_kind: t.party_profile_id ? "business" : "person",
        name: pg?.name ?? (t.party_user_id ? people.get(t.party_user_id)?.name : null) ?? "Member", slug: pg?.slug ?? null,
        role: tieRoleToRole(t.role), detail: t.role === "co_owner" ? "Co-owner" : t.role === "lessor" ? "Leasing out" : null,
        share_pct: null, joint_no_split: false, access: tieAccess(t.role, t.permission), is_primary: t.role === "owner",
        status: TIE_STATUS[t.status] ?? "active", confidence: confidence(t.source, t.status), source: t.source, on_horsegpt: true,
        starts_on: t.start_date, ends_on: t.end_date, invite_expires_at: null,
        is_me: (t.party_user_id != null && t.party_user_id === uid) || (t.party_profile_id != null && myPages.has(t.party_profile_id)),
      };
    }),
  };
}

export async function getPageState(page: PageRef): Promise<{ state: PageState; load: Loaded<PageState>["state"] }> {
  const lines = await getLines(page);
  const mine = lines.rows.filter((l) => l.is_me && l.status === "active");
  const order: Access[] = ["Full owner", "Can edit", "Can add records", "Can view"];
  const best = mine.sort((x, y) => order.indexOf(x.access) - order.indexOf(y.access))[0];
  let claimed = true;
  if (page.kind === "profile" && UUID.test(page.ref)) {
    const sb = await supabaseServer();
    const p = await loadRows<{ claim_status: string }>(sb.from("profiles").select("claim_status").eq("id", page.ref).limit(1));
    claimed = !p.rows[0] || p.rows[0].claim_status === "claimed" || p.rows[0].claim_status === "verified";
  }
  return { state: { ...EMPTY_STATE, my_access: best?.access ?? null, my_line_id: best?.id ?? null, claimed }, load: lines.state };
}

export async function getHistory(page: PageRef): Promise<Loaded<HistoryRow>> {
  const row = (h: Partial<HistoryRow> & { id: string; at: string; action: string }): HistoryRow => ({
    actor_name: null, subject_name: null, role: null, share_before: null, share_after: null, approved_by: null, has_document: false, note: null, ...h,
  });
  if (page.kind === "profile") {
    if (!UUID.test(page.ref)) return { rows: [], state: "ok" };
    const t = await teamOf(page.ref);
    const rows = t.rows.filter((m) => m.role !== "owner").map((m) => row({ id: `team-${m.user_id}`, at: m.created_at,
      action: m.status === "active" ? "accepted" : "invited", subject_name: m.display_name, role: TEAM_ROLE_IN[m.role] ?? (m.role as Role) }));
    return { state: t.state, rows: rows.sort((a, b) => b.at.localeCompare(a.at)) };
  }
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const [ties, transfers] = await Promise.all([
    horseTies(a.id, ["pending", "active", "declined", "ended"]),
    loadRows<{ id: string; kind: string; from_user: string | null; to_user: string | null; status: string; sale_date: string | null; proof_path: string | null; decided_at: string | null; created_at: string }>(
      sb.from("animal_transfers").select("id,kind,from_user,to_user,status,sale_date,proof_path,decided_at,created_at").eq("animal_id", a.id).order("created_at").limit(100)),
  ]);
  const people = await memberCards([...ties.rows.flatMap((t) => [t.party_user_id, t.created_by]), ...transfers.rows.flatMap((x) => [x.from_user, x.to_user])]);
  const pages = await pageNames(ties.rows.map((t) => t.party_profile_id));
  const nm = (id: string | null) => (id ? people.get(id)?.name ?? "Member" : null);
  const out: HistoryRow[] = [];
  for (const t of ties.rows) {
    const who = t.party_profile_id ? pages.get(t.party_profile_id)?.name ?? "A page" : nm(t.party_user_id);
    const role = tieRoleToRole(t.role);
    const base = { subject_name: who, role, note: t.source === "transfer" ? "From a sale" : null };
    if (t.created_by && t.created_by !== t.party_user_id && t.source !== "transfer") out.push(row({ id: `${t.id}-i`, at: t.created_at, action: "invited", actor_name: nm(t.created_by), ...base }));
    if (t.responded_at && (t.status === "active" || t.status === "ended")) out.push(row({ id: `${t.id}-a`, at: t.responded_at, action: t.role === "breeder" && t.source !== "user" ? "breeder_set" : "accepted", ...base }));
    if (t.status === "declined") out.push(row({ id: `${t.id}-d`, at: t.responded_at ?? t.created_at, action: "declined", ...base }));
    if (t.status === "ended" && t.end_date) out.push(row({ id: `${t.id}-e`, at: `${t.end_date}T12:00:00Z`, action: t.role === "lessee" ? "lease_ended" : "removed", ...base }));
  }
  for (const x of transfers.rows) {
    if (x.status !== "accepted" && x.status !== "approved") continue;
    out.push(row({ id: `tr-${x.id}`, at: x.decided_at ?? x.created_at, action: x.kind === "claim" ? "claimed" : "sold", subject_name: nm(x.to_user),
      actor_name: nm(x.from_user), has_document: Boolean(x.proof_path), note: x.sale_date ? `Date of sale ${x.sale_date}` : null }));
  }
  const state = ties.state === "error" || transfers.state === "error" ? "error" : ties.state;
  return { state, rows: out.sort((p, q) => q.at.localeCompare(p.at)) };
}

export async function getNeedsMe(): Promise<Loaded<NeedsItem>> {
  const uid = await me();
  if (!uid) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const [ties, transfers, teams, myPages] = await Promise.all([
    loadRows<TieRow>(sb.from("animal_ties").select(TIE_COLS).eq("status", "pending").order("created_at", { ascending: false }).limit(200)),
    loadRows<{ id: string; animal_id: string; kind: string; from_user: string | null; to_user: string | null; sale_date: string | null; note: string | null; created_by: string | null }>(
      sb.from("animal_transfers").select("id,animal_id,kind,from_user,to_user,sale_date,note,created_by").eq("status", "pending").limit(100)),
    loadRows<{ profile_id: string; role: string; added_by: string | null; created_at: string }>(
      sb.from("org_members").select("profile_id,role,added_by,created_at").eq("user_id", uid).eq("status", "invited")),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("owner_id", uid).limit(200)),
  ]);
  const owned = new Map(myPages.rows.map((p) => [p.id, p.name]));
  const animalIds = [...new Set([...ties.rows.map((t) => t.animal_id), ...transfers.rows.map((t) => t.animal_id)])];
  const [animals, people, pages] = await Promise.all([
    animalIds.length ? loadRows<{ id: string; name: string; owner_id: string }>(sb.from("animals").select("id,name,owner_id").in("id", animalIds)) : Promise.resolve({ rows: [], state: "ok" as const }),
    memberCards([...ties.rows.flatMap((t) => [t.created_by, t.party_user_id]), ...transfers.rows.flatMap((t) => [t.from_user, t.to_user]), ...teams.rows.map((t) => t.added_by)]),
    pageNames(teams.rows.map((t) => t.profile_id)),
  ]);
  const horse = (id: string) => animals.rows.find((x) => x.id === id);
  const nm = (id: string | null) => (id ? people.get(id)?.name ?? "A member" : null);
  const base = { share_pct: null, answer_by: null, for_name: null, subject_name: null, message: null } as const;
  const out: NeedsItem[] = [];
  for (const t of ties.rows) {
    const h = horse(t.animal_id);
    const page = { page_kind: "animal" as const, page_ref: `a-${t.animal_id}`, page_name: h?.name ?? "A horse" };
    const selfRequest = t.created_by != null && (t.created_by === t.party_user_id || (t.party_profile_id != null && owned.has(t.party_profile_id) && t.created_by === uid));
    if (t.party_user_id === uid && t.created_by !== uid) {
      out.push({ ...base, id: `tie:${t.id}`, kind: "invite", ...page, from_name: nm(t.created_by), role: tieRoleToRole(t.role), access: tieAccess(t.role, t.permission) });
    } else if (t.party_profile_id && owned.has(t.party_profile_id) && t.created_by !== uid) {
      out.push({ ...base, id: `tie:${t.id}`, kind: "business_invite", ...page, from_name: nm(t.created_by), for_name: owned.get(t.party_profile_id) ?? null,
        role: tieRoleToRole(t.role), access: tieAccess(t.role, t.permission) });
    } else if (selfRequest && t.created_by !== uid) {
      out.push({ ...base, id: `tie:${t.id}`, kind: "access_request", ...page, from_name: nm(t.created_by), role: tieRoleToRole(t.role), access: "Can view" });
    }
  }
  for (const x of transfers.rows) {
    const h = horse(x.animal_id);
    const page = { page_kind: "animal" as const, page_ref: `a-${x.animal_id}`, page_name: h?.name ?? "A horse" };
    if (x.kind === "offer" && x.to_user === uid) {
      out.push({ ...base, id: `tr:${x.id}`, kind: "invite", ...page, from_name: nm(x.from_user), role: "owner", access: "Full owner",
        message: [x.sale_date ? `Sold on ${x.sale_date}` : null, x.note].filter(Boolean).join(" · ") || "They are handing the horse over to you." });
    } else if (x.kind === "claim" && h?.owner_id === uid) {
      out.push({ ...base, id: `tr:${x.id}`, kind: "access_request", ...page, from_name: nm(x.to_user), role: "owner", access: "Full owner",
        message: x.note ?? "Says this is their horse, with proof." });
    }
  }
  for (const t of teams.rows) {
    const pg = pages.get(t.profile_id);
    out.push({ ...base, id: `team:${t.profile_id}`, kind: "invite", page_kind: "profile", page_ref: pg?.slug ?? t.profile_id, page_name: pg?.name ?? "A page",
      from_name: nm(t.added_by), role: TEAM_ROLE_IN[t.role] ?? (t.role as Role), access: TEAM_ACCESS[t.role] ?? "Can view" });
  }
  const state = [ties.state, transfers.state, teams.state].includes("error") ? "error" : "ok";
  return { state, rows: out };
}

// The open sale of a horse (whole horse only: shares are not in the backend).
export async function getOpenChange(page: PageRef): Promise<Loaded<ChangeLine>> {
  if (page.kind !== "animal") return { rows: [], state: "ok" };
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; kind: string; from_user: string | null; to_user: string | null; sale_date: string | null; status: string }>(
    sb.from("animal_transfers").select("id,kind,from_user,to_user,sale_date,status").eq("animal_id", a.id).eq("kind", "offer").eq("status", "pending").limit(5));
  const people = await memberCards(r.rows.flatMap((x) => [x.from_user, x.to_user]));
  const rows: ChangeLine[] = r.rows.flatMap((x) => {
    const common = { change_id: x.id, kind: "sale", date_of_sale: x.sale_date, status: x.status, sold_pct: 100, party_kind: "person" as const, share_before: null, share_after: null };
    return [
      { ...common, name: (x.from_user && people.get(x.from_user)?.name) || "Owner", side: "seller" as const, must_sign: true, decision: "yes" as const },
      { ...common, name: (x.to_user && people.get(x.to_user)?.name) || "Anyone with the code", side: "buyer" as const, must_sign: true, decision: null },
    ];
  });
  return { state: r.state, rows };
}

export async function searchParties(q: string): Promise<Loaded<PartyHit>> {
  const term = q.trim().slice(0, 80);
  if (term.length < 2) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const [people, pages] = await Promise.all([
    loadRows<{ user_id: string; member_no: number; display_name: string; city: string | null; residence_state: string | null }>(sb.rpc("member_search", { p_q: term, p_limit: 10 })),
    loadRows<{ id: string; kind: string; slug: string; name: string; city: string | null; state: string | null }>(sb.rpc("page_search", { p_q: term, p_kinds: null, p_state: null, p_limit: 10 })),
  ]);
  const where = (a: string | null, b: string | null) => [a, b].filter(Boolean).join(", ") || null;
  return {
    state: people.state === "ok" || pages.state === "ok" ? "ok" : people.state,
    rows: [
      ...people.rows.map((p): PartyHit => ({ party_id: `u:${p.user_id}:${p.member_no}`, name: p.display_name, kind: "person", slug: null,
        detail: [`Member #${p.member_no}`, where(p.city, p.residence_state)].filter(Boolean).join(" · ") })),
      ...pages.rows.map((p): PartyHit => ({ party_id: `p:${p.id}`, name: p.name, kind: "business", slug: p.slug, detail: where(p.city, p.state) })),
    ],
  };
}

export async function getBusinessHorses(profileId: string): Promise<Loaded<BusinessHorse>> {
  if (!UUID.test(profileId)) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<{ animal_id: string; name: string; role: string; start_date: string | null; end_date: string | null }>(
    sb.rpc("profile_horses", { p_profile: profileId, p_roles: null }));
  return {
    state: r.state,
    rows: r.rows.map((h) => ({ horse_ref: `a-${h.animal_id}`, name: h.name, call_name: null,
      role: (h.role === "farm" ? "owner" : tieRoleToRole(h.role)), status: h.end_date && h.end_date < new Date().toISOString().slice(0, 10) ? "ended" : "active",
      ends_on: h.end_date, added_by_name: null })),
  };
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
