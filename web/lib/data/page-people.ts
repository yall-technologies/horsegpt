import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { EMPTY_STATE, type Access, type Line, type PageKind, type PageState, type Role } from "@/lib/people";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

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
// Migration 20261216230000_horsegpt_screen_gaps.sql adds what the People screens needed:
//   animal_ties + party_name (people not on HorseGPT), share_pct, joint_no_split, is_primary, can_add_records, request_note and the
//   roles vet, care, staff and client; ownership_changes + ownership_change_lines (owner share changes, everyone says yes, 7-day
//   cool-down); animal_leases, animal_liens, animal_disputes (an open dispute freezes the people lines); people_history (append-only,
//   written by triggers). Still not in the backend: requests to join a business page (pages are joined by invite only).
//   "Can add records" = permission view with can_add_records on.

export type PageRef = { kind: PageKind; ref: string };

type HistRow = { id: number; actor: string | null; action: string; ref_id: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null; at: string };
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
  owner: "owner", co_owner: "owner", lessor: "owner", standing_location: "stands_at", barn_manager: "manager", media_manager: "staff", vet: "care_provider", care: "care_provider",
};
export const tieRoleToRole = (r: string) => (TIE_ROLE_IN[r] ?? r) as Role;
const TEAM_ROLE_IN: Record<string, Role> = { owner: "owner", admin: "manager", staff: "staff", client: "client", vet: "care_provider", viewer: "client" };
const TEAM_ACCESS: Record<string, Access> = { owner: "Full owner", admin: "Can edit", staff: "Can add records", vet: "Can add records", client: "Can view", viewer: "Can view" };
function tieAccess(role: string, permission: string, canAdd = false): Access {
  if (permission === "manage") return role === "owner" || role === "co_owner" ? "Full owner" : "Can edit";
  if (permission === "edit") return "Can edit";
  return canAdd ? "Can add records" : "Can view";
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
  if (m && UUID.test((m[1] ?? ""))) return { id: (m[1] ?? ""), state: "ok" };
  if (UUID.test(ref)) return { id: ref, state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<{ animal_id: string }>(sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref.slice(0, 80)).limit(1));
  return { id: r.rows[0]?.animal_id ?? null, state: r.state };
}

type TieRow = { id: string; animal_id: string; party_user_id: string | null; party_profile_id: string | null; party_name: string | null; role: string; permission: string;
  status: string; start_date: string | null; end_date: string | null; source: string; created_by: string | null; created_at: string; responded_at: string | null;
  share_pct: number | string | null; joint_no_split: boolean; is_primary: boolean; can_add_records: boolean; request_note: string | null };
const TIE_COLS = "id,animal_id,party_user_id,party_profile_id,party_name,role,permission,status,start_date,end_date,source,created_by,created_at,responded_at,share_pct,joint_no_split,is_primary,can_add_records,request_note";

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
        name: pg?.name ?? t.party_name ?? (t.party_user_id ? people.get(t.party_user_id)?.name : null) ?? "Member", slug: pg?.slug ?? null,
        role: tieRoleToRole(t.role), detail: t.role === "co_owner" ? "Co-owner" : t.role === "lessor" ? "Leasing out" : null,
        share_pct: t.share_pct == null ? null : Number(t.share_pct), joint_no_split: t.joint_no_split, access: tieAccess(t.role, t.permission, t.can_add_records),
        is_primary: t.is_primary, status: TIE_STATUS[t.status] ?? "active", confidence: confidence(t.source, t.status), source: t.source,
        on_horsegpt: t.party_name == null,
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
  let ownerOfRecord = false;
  const extra: Partial<PageState> = {};
  if (page.kind === "profile" && UUID.test(page.ref)) {
    const sb = await supabaseServer();
    const p = await loadRows<{ claim_status: string }>(sb.from("profiles").select("claim_status").eq("id", page.ref).limit(1));
    claimed = !p.rows[0] || p.rows[0].claim_status === "claimed" || p.rows[0].claim_status === "verified";
  } else if (page.kind === "animal") {
    const a = await animalIdOf(page.ref);
    if (a.id) {
      const sb = await supabaseServer();
      const [disp, lease, lien, done, made] = await Promise.all([
        loadRows<{ id: string }>(sb.from("animal_disputes").select("id").eq("animal_id", a.id).eq("status", "open").limit(1)),
        loadRows<{ id: string }>(sb.from("animal_leases").select("id").eq("animal_id", a.id).in("status", ["offered", "active"]).limit(1)),
        loadRows<{ id: string }>(sb.from("animal_liens").select("id").eq("animal_id", a.id).is("released_on", null).limit(1)),
        loadRows<{ decided_at: string | null }>(sb.from("ownership_changes").select("decided_at").eq("animal_id", a.id).eq("status", "done").order("decided_at", { ascending: false }).limit(1)),
        sb.auth.getUser().then(async ({ data }) => data.user
          ? loadRows<{ id: string }>(sb.from("animals").select("id").eq("id", a.id!).eq("owner_id", data.user.id).limit(1))
          : { rows: [] as { id: string }[], state: "ok" as const }),
      ]);
      // The member who added the horse is its owner in the database (animals.owner_id: tie_add and transfers already treat
      // them so) even before any owner line exists. The People tab gave them "ask an owner to add you" on their own horse (2.112).
      if (made.rows.length > 0 && !best) ownerOfRecord = true;
      extra.frozen = disp.rows.length > 0;
      extra.lease_open = lease.rows.length > 0;
      extra.lien_on_file = lien.rows.length > 0;
      const at = done.rows[0]?.decided_at;
      const until = at ? new Date(new Date(at).getTime() + 7 * 86_400_000) : null;
      extra.cooldown_until = until && until.getTime() > Date.now() ? until.toISOString().slice(0, 10) : null;
    }
  }
  return { state: { ...EMPTY_STATE, ...extra, my_access: best?.access ?? (ownerOfRecord ? "Full owner" : null), my_line_id: best?.id ?? null, claimed }, load: lines.state };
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
  const [hist, transfers] = await Promise.all([
    loadRows<HistRow>(sb.from("people_history").select("id,actor,action,ref_id,before,after,at").eq("animal_id", a.id).order("at", { ascending: false }).limit(300)),
    loadRows<{ id: string; kind: string; from_user: string | null; to_user: string | null; status: string; sale_date: string | null; proof_path: string | null; decided_at: string | null; created_at: string }>(
      sb.from("animal_transfers").select("id,kind,from_user,to_user,status,sale_date,proof_path,decided_at,created_at").eq("animal_id", a.id).order("created_at").limit(100)),
  ]);
  const idOf = (j: Record<string, unknown> | null, k: string) => (j && typeof j[k] === "string" ? (j[k] as string) : null);
  const people = await memberCards([...hist.rows.flatMap((h) => [h.actor, idOf(h.after, "party_user_id"), idOf(h.after, "lessee_user_id")]), ...transfers.rows.flatMap((x) => [x.from_user, x.to_user])]);
  const pages = await pageNames(hist.rows.map((h) => idOf(h.after, "party_profile_id")));
  const nm = (id: string | null) => (id ? people.get(id)?.name ?? "Member" : null);
  const num = (j: Record<string, unknown> | null, k: string) => (j && j[k] != null && !Number.isNaN(Number(j[k])) ? Number(j[k]) : null);
  const out: HistoryRow[] = [];
  for (const h of hist.rows) {
    const after = h.after ?? {};
    const who = idOf(after, "party_profile_id") ? pages.get(idOf(after, "party_profile_id")!)?.name ?? "A page"
      : idOf(after, "party_name") ?? nm(idOf(after, "party_user_id")) ?? nm(idOf(after, "lessee_user_id")) ?? idOf(after, "lessee_name");
    const roleRaw = idOf(after, "role");
    const base = { id: String(h.id), at: h.at, actor_name: nm(h.actor), subject_name: who, role: roleRaw ? tieRoleToRole(roleRaw) : null };
    const selfMade = h.actor != null && h.actor === idOf(after, "party_user_id");
    switch (h.action) {
      case "tie_added": out.push(row({ ...base, action: selfMade ? "accepted" : "invited" })); break;
      case "tie_active": out.push(row({ ...base, action: "accepted" })); break;
      case "tie_declined": out.push(row({ ...base, action: "declined" })); break;
      case "tie_ended": out.push(row({ ...base, action: selfMade ? "left" : "removed" })); break;
      case "tie_claimed": out.push(row({ ...base, action: "accepted", note: "Joined HorseGPT and took this line" })); break;
      case "share_changed": out.push(row({ ...base, action: "share_changed", share_before: num(h.before, "share_pct"), share_after: num(h.after, "share_pct") })); break;
      case "primary_changed": if (after.is_primary === true) out.push(row({ ...base, action: "primary_changed" })); break;
      case "ownership_proposed": out.push(row({ ...base, subject_name: null, action: "change_sent", note: idOf(after, "note") })); break;
      case "ownership_done": out.push(row({ ...base, subject_name: null, action: "share_changed", note: "Everyone said yes" })); break;
      case "lease_active": out.push(row({ ...base, action: "lease_started" })); break;
      case "lease_ended": out.push(row({ ...base, action: "lease_ended" })); break;
      case "dispute_opened": out.push(row({ ...base, subject_name: null, action: "dispute_opened", note: idOf(after, "reason") })); break;
      case "dispute_settled": out.push(row({ ...base, subject_name: null, action: "dispute_settled" })); break;
      default: break; // other changes (a note, a date) are kept in the backend's history but not listed here
    }
  }
  for (const x of transfers.rows) {
    if (x.status !== "accepted" && x.status !== "approved") continue;
    out.push(row({ id: `tr-${x.id}`, at: x.decided_at ?? x.created_at, action: x.kind === "claim" ? "claimed" : "sold", subject_name: nm(x.to_user),
      actor_name: nm(x.from_user), has_document: Boolean(x.proof_path), note: x.sale_date ? `Date of sale ${x.sale_date}` : null }));
  }
  const state = hist.state === "error" || transfers.state === "error" ? "error" : hist.state;
  return { state, rows: out.sort((p, q) => q.at.localeCompare(p.at)) };
}

export async function getNeedsMe(): Promise<Loaded<NeedsItem>> {
  const uid = await me();
  if (!uid) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const [ties, transfers, teams, myPages, changes] = await Promise.all([
    loadRows<TieRow>(sb.from("animal_ties").select(TIE_COLS).eq("status", "pending").order("created_at", { ascending: false }).limit(200)),
    loadRows<{ id: string; animal_id: string; kind: string; from_user: string | null; to_user: string | null; sale_date: string | null; note: string | null; created_by: string | null }>(
      sb.from("animal_transfers").select("id,animal_id,kind,from_user,to_user,sale_date,note,created_by").eq("status", "pending").limit(100)),
    loadRows<{ profile_id: string; role: string; added_by: string | null; created_at: string }>(
      sb.from("org_members").select("profile_id,role,added_by,created_at").eq("user_id", uid).eq("status", "invited")),
    loadRows<{ id: string; name: string }>(sb.from("profiles").select("id,name").eq("owner_id", uid).limit(200)),
    loadRows<{ change_id: string; share_pct: number | string | null; joint_no_split: boolean; decision: string | null }>(
      sb.from("ownership_change_lines").select("change_id,share_pct,joint_no_split,decision").eq("party_user_id", uid).is("decision", null).limit(50)),
  ]);
  const waiting = changes.rows.length
    ? await loadRows<{ id: string; animal_id: string; kind: string; date_of_sale: string | null; note: string | null; created_by: string }>(
        sb.from("ownership_changes").select("id,animal_id,kind,date_of_sale,note,created_by").in("id", changes.rows.map((c) => c.change_id)).eq("status", "waiting"))
    : { rows: [], state: "ok" as const };
  const owned = new Map(myPages.rows.map((p) => [p.id, p.name]));
  const animalIds = [...new Set([...ties.rows.map((t) => t.animal_id), ...transfers.rows.map((t) => t.animal_id), ...waiting.rows.map((c) => c.animal_id)])];
  const [animals, people, pages] = await Promise.all([
    animalIds.length ? loadRows<{ id: string; name: string; owner_id: string }>(sb.from("animals").select("id,name,owner_id").in("id", animalIds)) : Promise.resolve({ rows: [], state: "ok" as const }),
    memberCards([...waiting.rows.map((c) => c.created_by), ...ties.rows.flatMap((t) => [t.created_by, t.party_user_id]), ...transfers.rows.flatMap((t) => [t.from_user, t.to_user]), ...teams.rows.map((t) => t.added_by)]),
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
      out.push({ ...base, id: `tie:${t.id}`, kind: "access_request", ...page, from_name: nm(t.created_by), role: tieRoleToRole(t.role), access: "Can view", message: t.request_note });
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
  for (const c of waiting.rows) {
    const mine = changes.rows.find((x) => x.change_id === c.id);
    const h = horse(c.animal_id);
    out.push({ ...base, id: `oc:${c.id}`, kind: "share_change", page_kind: "animal", page_ref: `a-${c.animal_id}`, page_name: h?.name ?? "A horse", from_name: nm(c.created_by),
      role: "owner", access: "Full owner", share_pct: mine?.share_pct == null ? null : Number(mine.share_pct),
      message: [mine?.joint_no_split ? "Joint owner, no split" : null, c.date_of_sale ? `Date ${c.date_of_sale}` : null, c.note].filter(Boolean).join(" · ") || null });
  }
  for (const t of teams.rows) {
    const pg = pages.get(t.profile_id);
    out.push({ ...base, id: `team:${t.profile_id}`, kind: "invite", page_kind: "profile", page_ref: pg?.slug ?? t.profile_id, page_name: pg?.name ?? "A page",
      from_name: nm(t.added_by), role: TEAM_ROLE_IN[t.role] ?? (t.role as Role), access: TEAM_ACCESS[t.role] ?? "Can view" });
  }
  // Join requests on farm and business pages I own or run (team_join_requests).
  const asks = await loadRows<{ id: string; page_name: string; page_slug: string; member_name: string; role: string; asked_as: string | null; note: string | null; created_at: string }>(
    sb.rpc("team_requests_to_answer"));
  for (const r of asks.rows) {
    out.push({ ...base, id: `treq:${r.id}`, kind: "access_request", page_kind: "profile", page_ref: r.page_slug, page_name: r.page_name, from_name: r.member_name,
      role: TEAM_ROLE_IN[r.role] ?? (r.role as Role), access: TEAM_ACCESS[r.role] ?? "Can view",
      message: [r.asked_as ? `Asked to join as ${r.asked_as.toLowerCase()}` : null, r.note].filter(Boolean).join(" · ") || null,
      answer_by: new Date(Date.parse(r.created_at) + 3 * 86_400_000).toISOString() });
  }
  const state = [ties.state, transfers.state, teams.state, changes.state, waiting.state, asks.state].includes("error") ? "error" : "ok";
  return { state, rows: out };
}

// The open change of a horse: an owner share change (everyone on the list says yes) or the sale of the whole horse.
export async function getOpenChange(page: PageRef): Promise<Loaded<ChangeLine>> {
  if (page.kind !== "animal") return { rows: [], state: "ok" };
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const [r, oc] = await Promise.all([
    loadRows<{ id: string; kind: string; from_user: string | null; to_user: string | null; sale_date: string | null; status: string }>(
      sb.from("animal_transfers").select("id,kind,from_user,to_user,sale_date,status").eq("animal_id", a.id).eq("kind", "offer").eq("status", "pending").limit(5)),
    loadRows<{ id: string; kind: string; date_of_sale: string | null; status: string }>(
      sb.from("ownership_changes").select("id,kind,date_of_sale,status").eq("animal_id", a.id).eq("status", "waiting").limit(1)),
  ]);
  const lines = oc.rows[0]
    ? await loadRows<{ change_id: string; party_user_id: string; share_pct: number | string | null; joint_no_split: boolean; must_sign: boolean; decision: string | null }>(
        sb.from("ownership_change_lines").select("change_id,party_user_id,share_pct,joint_no_split,must_sign,decision").eq("change_id", oc.rows[0].id))
    : { rows: [], state: "ok" as const };
  const now = oc.rows[0] ? await horseTies(a.id, ["active"]) : { rows: [] as TieRow[], state: "ok" as const };
  const people = await memberCards([...r.rows.flatMap((x) => [x.from_user, x.to_user]), ...lines.rows.map((l) => l.party_user_id)]);
  const rows: ChangeLine[] = r.rows.flatMap((x) => {
    const common = { change_id: x.id, kind: "sale", date_of_sale: x.sale_date, status: x.status, sold_pct: 100, party_kind: "person" as const, share_before: null, share_after: null };
    return [
      { ...common, name: (x.from_user && people.get(x.from_user)?.name) || "Owner", side: "seller" as const, must_sign: true, decision: "yes" as const },
      { ...common, name: (x.to_user && people.get(x.to_user)?.name) || "Anyone with the code", side: "buyer" as const, must_sign: true, decision: null },
    ];
  });
  if (oc.rows[0]) {
    const c = oc.rows[0];
    for (const l of lines.rows) {
      const before = now.rows.find((t) => t.party_user_id === l.party_user_id && (t.role === "owner" || t.role === "co_owner"));
      rows.push({ change_id: c.id, kind: c.kind, date_of_sale: c.date_of_sale, status: c.status, sold_pct: null, party_kind: "person", name: people.get(l.party_user_id)?.name ?? "Member",
        side: "owner", share_before: before?.share_pct == null ? null : Number(before.share_pct), share_after: l.share_pct == null ? null : Number(l.share_pct),
        must_sign: l.must_sign, decision: (l.decision as "yes" | "no" | null) ?? null });
    }
  }
  return { state: r.state === "ok" ? oc.state : r.state, rows };
}

// Leases and liens on a horse (owner and managers only; row security shows nobody else any).
export type LeaseRow = { id: string; lessee: string; kind: string; association: string | null; starts_on: string; ends_on: string | null; status: string };
export type LienRow = { id: string; holder_name: string; amount_cents: number | null; filed_on: string | null; released_on: string | null; note: string | null };
export async function getLeases(page: PageRef): Promise<Loaded<LeaseRow>> {
  if (page.kind !== "animal") return { rows: [], state: "ok" };
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; lessee_user_id: string | null; lessee_name: string | null; kind: string; association: string | null; starts_on: string; ends_on: string | null; status: string }>(
    sb.from("animal_leases").select("id,lessee_user_id,lessee_name,kind,association,starts_on,ends_on,status").eq("animal_id", a.id).order("starts_on", { ascending: false }).limit(50));
  const people = await memberCards(r.rows.map((l) => l.lessee_user_id));
  return { state: r.state, rows: r.rows.map((l) => ({ id: l.id, lessee: l.lessee_name ?? (l.lessee_user_id ? people.get(l.lessee_user_id)?.name : null) ?? "Member", kind: l.kind,
    association: l.association, starts_on: l.starts_on, ends_on: l.ends_on, status: l.status })) };
}
export async function getLiens(page: PageRef): Promise<Loaded<LienRow>> {
  if (page.kind !== "animal") return { rows: [], state: "ok" };
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const r = await loadRows<LienRow>(sb.from("animal_liens").select("id,holder_name,amount_cents,filed_on,released_on,note").eq("animal_id", a.id).order("created_at", { ascending: false }).limit(50));
  return r;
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
        detail: [where(p.city, p.residence_state) ?? "Member"].join(" · ") })),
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
/** My own open request to join a farm or business page, if any. */
export async function getMyJoinRequest(profileId: string): Promise<{ id: string; asked_as: string | null; created_at: string } | null> {
  if (!UUID.test(profileId)) return null;
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; asked_as: string | null; created_at: string }>(sb.rpc("team_my_request", { p_profile: profileId }));
  return r.rows[0] ?? null;
}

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
