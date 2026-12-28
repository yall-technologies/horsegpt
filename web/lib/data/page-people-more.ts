import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Role } from "@/lib/people";
import { loadRows, type Loaded } from "@core/data/safe";
import { sharesIn, type ShareLine } from "@/lib/share-lines";
import { UUID, animalIdOf, horseTies, memberCards, pageNames, tieRoleToRole, type PageRef, type TieRow } from "./page-people-shared";

export type ChangeLine = {
  change_id: string; kind: string; date_of_sale: string | null; status: string; sold_pct: number | null;
  party_kind: "person" | "business"; name: string; side: "seller" | "buyer" | "owner";
  share_before: number | null; share_after: number | null; must_sign: boolean; decision: "yes" | "no" | null;
};

export type PartyHit = { party_id: string; name: string; kind: "person" | "business"; slug: string | null; detail: string | null };
export type BusinessHorse = { horse_ref: string; name: string; call_name: string | null; role: Role; status: string; ends_on: string | null; added_by_name: string | null };

// Which co-owners have said yes to a sale (sale_answers shows it only to the people in the sale).
export type SaleAnswer = { sale: string; signer: string; party_profile_id: string | null; share_pct: number | null; said_yes: boolean };
export async function saleAnswers(sales: string[]): Promise<SaleAnswer[]> {
  const sb = await supabaseServer();
  const all = await Promise.all(sales.map(async (sale) => {
    const r = await loadRows<Omit<SaleAnswer, "sale">>(sb.rpc("sale_answers", { p_transfer: sale }));
    return r.rows.map((s) => ({ ...s, sale, share_pct: s.share_pct == null ? null : Number(s.share_pct) }));
  }));
  return all.flat();
}

// The open change of a horse: an owner share change (everyone on the list says yes) or the sale of the whole horse.
export async function getOpenChange(page: PageRef): Promise<Loaded<ChangeLine>> {
  if (page.kind !== "animal") return { rows: [], state: "ok" };
  const a = await animalIdOf(page.ref);
  if (!a.id) return { rows: [], state: a.state };
  const sb = await supabaseServer();
  const [r, oc] = await Promise.all([
    loadRows<{ id: string; kind: string; from_user: string | null; to_user: string | null; sale_date: string | null; status: string; buyer_yes_at: string | null }>(
      sb.from("animal_transfers").select("id,kind,from_user,to_user,sale_date,status,buyer_yes_at").eq("animal_id", a.id).or("kind.eq.offer,buyer_yes_at.not.is.null").eq("status", "pending").limit(5)),
    loadRows<{ id: string; kind: string; date_of_sale: string | null; status: string }>(
      sb.from("ownership_changes").select("id,kind,date_of_sale,status").eq("animal_id", a.id).eq("status", "waiting").limit(1)),
  ]);
  const lines = oc.rows[0]
    ? await loadRows<ShareLine & { change_id: string; must_sign: boolean; decision: string | null }>(
        sb.from("ownership_change_lines").select("change_id,party_user_id,party_profile_id,share_pct,joint_no_split,other_shares,must_sign,decision").eq("change_id", oc.rows[0].id))
    : { rows: [], state: "ok" as const };
  const shares = lines.rows.flatMap(sharesIn);
  const now = oc.rows[0] ? await horseTies(a.id, ["active"]) : { rows: [] as TieRow[], state: "ok" as const };
  const signers = await saleAnswers(r.rows.map((x) => x.id));
  const [people, pages] = await Promise.all([
    memberCards([...r.rows.flatMap((x) => [x.from_user, x.to_user]), ...lines.rows.map((l) => l.party_user_id), ...signers.map((s) => s.signer)]),
    pageNames([...shares, ...signers].map((l) => l.party_profile_id)),
  ]);
  const party = (l: { party_profile_id: string | null }) => (l.party_profile_id ? "business" : "person");
  const nameOf = (user: string, page: string | null) => (page ? pages.get(page)?.name ?? "A business" : people.get(user)?.name ?? "Member");
  // The buyer sees a seller whose parent hasn't answered as still waiting, never who the parent is.
  const sellerWaits = (x: { id: string; from_user: string | null }) => signers.some((s) => s.sale === x.id && s.signer === x.from_user && !s.said_yes);
  const rows: ChangeLine[] = r.rows.flatMap((x) => {
    const common = { change_id: x.id, kind: "sale", date_of_sale: x.sale_date, status: x.status, sold_pct: 100, party_kind: "person" as const, share_before: null, share_after: null };
    return [
      { ...common, name: (x.from_user && people.get(x.from_user)?.name) || "Owner", side: "seller" as const, must_sign: true, decision: sellerWaits(x) ? null : "yes" as const },
      ...signers.filter((s) => s.sale === x.id && s.signer !== x.from_user).map((s) => ({ ...common, party_kind: party(s) as ChangeLine["party_kind"], share_before: s.share_pct, name: nameOf(s.signer, s.party_profile_id),
        side: "seller" as const, must_sign: true, decision: s.said_yes ? "yes" as const : null })),
      { ...common, name: (x.to_user && people.get(x.to_user)?.name) || "Anyone with the code", side: "buyer" as const, must_sign: true, decision: x.buyer_yes_at ? "yes" as const : null },
    ];
  });
  if (oc.rows[0]) {
    const c = oc.rows[0];
    for (const l of shares) {
      const before = now.rows.find((t) => (l.party_profile_id ? t.party_profile_id === l.party_profile_id : t.party_user_id === l.party_user_id) && (t.role === "owner" || t.role === "co_owner"));
      rows.push({ change_id: c.id, kind: c.kind, date_of_sale: c.date_of_sale, status: c.status, sold_pct: null, party_kind: party(l), name: nameOf(l.party_user_id, l.party_profile_id),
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
  const no = /^#?(\d{1,12})$/.exec(term)?.[1]; // a member number, with or without the #
  const sb = await supabaseServer();
  const [people, pages] = await Promise.all([
    loadRows<{ user_id: string; member_no: number; display_name: string; city: string | null; residence_state: string | null }>(no ? sb.rpc("member_by_number", { p_no: Number(no) }) : sb.rpc("member_search", { p_q: term, p_limit: 10 })),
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
