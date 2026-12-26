import "server-only";
import { VISIT_DB_KINDS, VISIT_TYPES, visitTitle, type VisitType } from "@/lib/vet";
import { addCareRecord, type CareDetails } from "./care";
import { db } from "@core/data/db";
import { myBarns, barnTeam } from "./barn-team";
import { loadRows, type Loaded } from "@core/data/safe";

// Vet practice tools. A vet is a HorseGPT member whom an owner shared a horse with (horse_shares, role vet / farrier / ...).
// Backend: 20261216130000_horsegpt_barn_care.sql. What row-level security allows (read before changing this file):
//   * my_care_horses() lists the horses shared with me; the name comes from it (the horse page itself may be hidden from me).
//   * care_records: I can read a horse's health records when the share lets me see health, and ADD one only when the share has
//     can_edit. Records I add show on the owner's care page like any other (Vet tab).
//   * providers / provider_horses: the owner's own "my pros" rows. providers.member_user_id = me lets me read the row that names me;
//     provider_horses rows are readable only while the horse is shared with me. Linking a horse to a pro does NOT share it.
//   * Billing: client_invoices.barn_id must be a page I own or manage with money access, so a vet bills from their own practice page
//     (a farm or business profile). A trigger refuses a client who is not on that page's team, so the owner joins as a "client" first.

export type Patient = { animalId: string; name: string; ownerId: string; role: string; canEdit: boolean; canSeeHealth: boolean; linked: boolean };

type ShareRow = { animal_id: string; role: string; can_edit: boolean; can_see_health: boolean; health_until: string | null; expires_at: string | null };
type CareHorse = { animal_id: string; name: string; barn_name: string | null; owner_id: string; is_mine: boolean; access: string };

/** Horses shared with me by their owners, with what I may do on each. `linked` = the owner also listed me under "my pros" for it. */
export async function listPatients(): Promise<Loaded<Patient>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const shares = await loadRows<ShareRow>(sb.from("horse_shares").select("animal_id,role,can_edit,can_see_health,health_until,expires_at").eq("user_id", userId).is("revoked_at", null).limit(500));
  if (shares.state !== "ok") return { rows: [], state: shares.state };
  const live = shares.rows.filter((s) => !s.expires_at || new Date(s.expires_at) > new Date());
  if (!live.length) return { rows: [], state: "ok" };
  const care = await loadRows<CareHorse>(sb.rpc("my_care_horses", { p_barn: null }));
  if (care.state !== "ok") return { rows: [], state: care.state };
  const by = new Map(care.rows.filter((h) => !h.is_mine).map((h) => [h.animal_id, h]));
  const pros = await loadRows<{ id: string }>(sb.from("providers").select("id").eq("member_user_id", userId).limit(50));
  const linked = new Set<string>();
  if (pros.rows.length) {
    const ph = await loadRows<{ animal_id: string }>(sb.from("provider_horses").select("animal_id").in("provider_id", pros.rows.map((p) => p.id)).limit(1000));
    ph.rows.forEach((r) => linked.add(r.animal_id));
  }
  const rows = live.flatMap((s) => {
    const h = by.get(s.animal_id);
    return h ? [{ animalId: s.animal_id, name: h.barn_name?.trim() || h.name, ownerId: h.owner_id, role: s.role, canEdit: s.can_edit, canSeeHealth: s.can_see_health && !(s.health_until && new Date(s.health_until) <= new Date()), linked: linked.has(s.animal_id) }] : [];
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { rows, state: "ok" };
}

export async function getPatient(animalId: string): Promise<Patient | null> {
  if (!/^[0-9a-f-]{36}$/i.test(animalId)) return null;
  return (await listPatients()).rows.find((p) => p.animalId === animalId) ?? null;
}

export type Visit = { id: string; animalId: string; date: string; kind: string; title: string; details: CareDetails & { app_kind?: string }; mine: boolean };
type VisitRow = { id: string; animal_id: string; kind: string; title: string | null; occurred_on: string; details: (CareDetails & { app_kind?: string }) | null; created_by: string };
const toVisit = (userId: string) => (r: VisitRow): Visit => ({ id: r.id, animalId: r.animal_id, date: r.occurred_on, kind: r.kind, title: r.title ?? "", details: r.details ?? {}, mine: r.created_by === userId });

/** A horse's health visits, newest first (mine and anyone else's the share lets me read). */
export async function listVisits(animalId: string): Promise<Loaded<Visit>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<VisitRow>(sb.from("care_records").select("id,animal_id,kind,title,occurred_on,details,created_by").eq("animal_id", animalId)
    .eq("area_code", "health").in("kind", VISIT_DB_KINDS).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(300));
  return { rows: r.rows.map(toVisit(userId)), state: r.state };
}

/** The visits I logged today, on any horse. */
export async function todaysVisits(today: string): Promise<Loaded<Visit>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<VisitRow>(sb.from("care_records").select("id,animal_id,kind,title,occurred_on,details,created_by").eq("created_by", userId)
    .eq("area_code", "health").eq("occurred_on", today).order("created_at", { ascending: false }).limit(100));
  return { rows: r.rows.map(toVisit(userId)), state: r.state };
}

/** My last visit date on each horse (for the patient list). */
export async function lastVisits(): Promise<Map<string, string>> {
  const { sb, userId } = await db();
  const out = new Map<string, string>();
  if (!userId) return out;
  const r = await loadRows<{ animal_id: string; occurred_on: string }>(sb.from("care_records").select("animal_id,occurred_on").eq("created_by", userId)
    .eq("area_code", "health").in("kind", VISIT_DB_KINDS).order("occurred_on", { ascending: false }).limit(1000));
  for (const x of r.rows) if (!out.has(x.animal_id)) out.set(x.animal_id, x.occurred_on);
  return out;
}

/** The owner's "my pros" row that names me, when it is linked to this horse (so the record is tied to it). */
async function myProviderFor(animalId: string): Promise<string | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const pros = await loadRows<{ id: string }>(sb.from("providers").select("id").eq("member_user_id", userId).limit(50));
  if (!pros.rows.length) return null;
  const ph = await loadRows<{ provider_id: string }>(sb.from("provider_horses").select("provider_id").eq("animal_id", animalId).in("provider_id", pros.rows.map((p) => p.id)).limit(5));
  return ph.rows[0]?.provider_id ?? null;
}

export type NewVisit = { animalId: string; type: VisitType; date: string; headline: string | null; findings: string | null; product: string | null; dose: string | null; recheckOn: string | null; vetName: string };

/** Save an exam, treatment or medicine as a care record in the health area. The money goes on a bill, not into expenses. */
export async function addVisit(v: NewVisit) {
  const t = VISIT_TYPES.find((x) => x.key === v.type)!;
  const details: CareDetails = { givenBy: v.vetName.slice(0, 200), visit: v.type === "medicine" ? undefined : v.type };
  if (v.findings) details.findings = v.findings;
  if (v.product) details.product = v.product;
  if (v.dose) details.dose = v.dose;
  return addCareRecord({
    animalId: v.animalId, area: "health", kind: t.kind, title: visitTitle(v.type, v.product, v.headline), date: v.date, details,
    providerId: await myProviderFor(v.animalId), nextDueOn: v.recheckOn,
  });
}

// ---------------------------------------------------------------- billing set-up

export type Practice = { id: string; name: string };
/** The page I bill from: the first farm or business page I own. */
export async function myPractice(): Promise<{ state: "ok" | "missing" | "error"; practice: Practice | null }> {
  const r = await myBarns();
  const own = r.rows.find((b) => b.my_role === "owner" && b.can_see_money);
  return { state: r.state, practice: own ? { id: own.barn_id, name: own.name } : null };
}

/** Is this owner already a client on my practice page (so I can bill them)? */
export async function isClientOf(practice: string, ownerId: string): Promise<boolean> {
  const t = await barnTeam(practice);
  return t.rows.some((m) => m.user_id === ownerId && m.role === "client");
}

/** Is this member a vet or other pro: a horse is shared with them in a pro role, or they are listed as a provider? Admins count. */
export async function isVetPro(): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const [shares, pros] = await Promise.all([
    loadRows<{ role: string }>(sb.from("horse_shares").select("role").eq("user_id", userId).is("revoked_at", null).limit(50)),
    loadRows<{ id: string }>(sb.from("providers").select("id").eq("member_user_id", userId).limit(1)),
  ]);
  return shares.rows.some((s) => ["vet", "farrier", "dentist", "chiropractor", "therapist", "trainer"].includes(s.role)) || pros.rows.length > 0;
}
