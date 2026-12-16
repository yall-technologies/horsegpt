import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { asTrust, type ClaimField, type ClaimStatus, type RecordStatus, type Reputation, type Rights, type SireResult, type TrustLevel } from "@/lib/community-core";
import type { ResultDraft } from "@/lib/csv-results";
import { loadRows, isMissing, type Loaded } from "./safe";
import { BUCKET, storeFile, type Result } from "./uploads";

// Community records: "This is wrong" claims, the audit queue, producer events, member-added results,
// sire pages and the member's own claims. Every read returns { rows, state }: state "missing" when the
// table/function isn't built yet (screens show their empty state), "error" when it failed. Every write
// returns { ok, data } or { ok: false, error, missing }. Records are free: nothing here checks a plan.
//
// Assumed backend (schema horsegpt; may be views over the plan's `records` schema). Row security on all.
//   record_claims        id uuid, filed_by uuid default auth.uid(), target_kind text ('result'|'horse'|'parentage'|'event'),
//                        target_id text, target_label text, field text (ClaimField), current_value text, proposed_value text,
//                        reason text (<=280), link text, evidence jsonb [{path,name,kind,size}], status text (ClaimStatus),
//                        posted_at date, expected_by date, decided_at timestamptz, decision_reason text, appealed bool,
//                        votes_agree int, votes_disagree int, votes_cant_tell int, created_at, updated_at.
//                        Members read their own rows.
//   record_claim_events  claim_id uuid, at timestamptz, kind text ('filed'|'question'|'in_review'|'vote'|'producer_reply'|
//                        'decided'|'appealed'|'withdrawn'), note text, by_label text ("A reviewer", "The producer")
//   record_votes         claim_id uuid, voter uuid default auth.uid(), vote text ('agree'|'disagree'|'cant_tell'), note text,
//                        created_at. Unique (claim_id, voter). Insert checks rights, recusal and 30 a day.
//   record_reputation    user_id uuid, rights_level text ('new'|'voter'|'trusted'|'producer'|'staff'), accepted_count int,
//                        rejected_count int, agreement_rate numeric null, open_claims int, votes_today int,
//                        account_days int, suspended_until date null
//   record_submissions   id uuid, filed_by uuid, method text ('photo'|'pdf'|'csv'|'typed'), file_name text, event_name text,
//                        rows_count int, pending_count int, official_count int, disputed_count int, trust_level int,
//                        official_on date, upload_id uuid null, created_at
//   record_producers     user_id uuid default auth.uid(), name text, website text, note text,
//                        status text ('pending'|'verified'|'rejected'), created_at, verified_at
//   event_claims         event_id uuid, claimed_by uuid default auth.uid(), note text, status text ('pending'|'verified'|'rejected'), created_at
//   events               (exists in lib/data/results.ts) id, name, starts_on, city, producer
//   sire_stats_v         sire_key text, sire_name text, reg_no text, foal_year int, offspring_count int, earners int,
//                        total_money numeric, last_pulled_at timestamptz, coverage_note text
//                        (counts only T4+ parentage and Official/Upheld results, plan section 10)
//   sire_offspring_results_v  sire_key, horse_name, record_id, foal_year, dam_name, parentage_trust int, event_name,
//                        event_date, discipline, division, place, money, trust_level int, status text (RecordStatus),
//                        source_label text, from_member bool
// Functions (rpc):
//   records_file_claim(p jsonb) -> { id, status, expected_by }       (enforces 3 open claims, deadlines, recusal)
//   records_withdraw_claim(p_claim uuid)
//   records_appeal_claim(p_claim uuid, p_reason text)                 (one appeal, within 10 days)
//   records_audit_queue(p_limit int) -> AuditItem[]                   (claims for this member to check, with recusal)
//   records_decide_claim(p_claim uuid, p_outcome text, p_reason text) (trusted auditors: simple claims; staff: all)
//   records_add_results(p_method text, p_file jsonb, p_event jsonb, p_rows jsonb) -> { submission_id, added, pending, duplicates }
//   records_producer_events() -> ProducerEvent[]
//   records_producer_disputes() -> ProducerDispute[]
//   records_publish_event(p_event uuid) -> int                        (raises the event's results to T2, official)
//   records_producer_respond(p_claim uuid, p_answer text ('confirm'|'correct'|'comment'), p_value text, p_note text)
// Storage: private bucket `records`: evidence at <user id>/evidence/<claim id>/<n>-<name>,
//          results sheets at <user id>/sheets/<sheet id>/<n>-<name>.

type PgError = { code?: string; message?: string } | null;
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
function fail<T>(e: PgError, what: string): Result<T> {
  const missing = isMissing(e);
  // Messages raised by the backend's own checks (limits, deadlines) are written for members: show them.
  const own = e?.code === "P0001" && e.message ? e.message : null;
  return { ok: false, missing, error: missing ? `${what} isn't switched on yet. Nothing was lost.` : own ?? `${what} didn't go through. Check your signal and try again.` };
}

// ---------- Claims ----------

export type Evidence = { path: string; name: string; kind: string; size: number; url?: string | null };
export type Claim = {
  id: string; target_kind: "result" | "horse" | "parentage" | "event"; target_id: string; target_label: string; field: ClaimField;
  current_value: string | null; proposed_value: string | null; reason: string | null; link: string | null; evidence: Evidence[];
  status: ClaimStatus; posted_at: string | null; expected_by: string | null; decided_at: string | null; decision_reason: string | null;
  appealed: boolean; votes_agree: number; votes_disagree: number; votes_cant_tell: number; created_at: string;
};
export type ClaimEvent = { claim_id: string; at: string; kind: string; note: string | null; by_label: string | null };
const CLAIM_COLS = "id,target_kind,target_id,target_label,field,current_value,proposed_value,reason,link,evidence,status,posted_at,expected_by,decided_at,decision_reason,appealed,votes_agree,votes_disagree,votes_cant_tell,created_at";

const fixClaim = <T extends Claim>(c: T): T => ({ ...c, evidence: Array.isArray(c.evidence) ? c.evidence : [], appealed: Boolean(c.appealed),
  votes_agree: Number(c.votes_agree ?? 0), votes_disagree: Number(c.votes_disagree ?? 0), votes_cant_tell: Number(c.votes_cant_tell ?? 0) });

export async function myClaims(): Promise<Loaded<Claim>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<Claim>(sb.from("record_claims").select(CLAIM_COLS).eq("filed_by", u.user.id).order("created_at", { ascending: false }).limit(200));
  return { ...r, rows: r.rows.map(fixClaim) };
}

export async function getClaim(id: string): Promise<{ claim: Claim | null; events: ClaimEvent[]; state: Loaded<Claim>["state"] }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { claim: null, events: [], state: "ok" };
  const sb = await supabaseServer();
  const [c, ev] = await Promise.all([
    loadRows<Claim>(sb.from("record_claims").select(CLAIM_COLS).eq("id", id).limit(1)),
    loadRows<ClaimEvent>(sb.from("record_claim_events").select("claim_id,at,kind,note,by_label").eq("claim_id", id).order("at", { ascending: true }).limit(100)),
  ]);
  const claim = c.rows[0] ? fixClaim(c.rows[0]) : null;
  if (claim) claim.evidence = await withLinks(claim.evidence);
  return { claim, events: ev.rows, state: c.state };
}

async function withLinks(list: Evidence[]): Promise<Evidence[]> {
  if (!list.length) return list;
  try {
    const sb = await supabaseServer();
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(list.map((e) => e.path), 600);
    const by = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
    return list.map((e) => ({ ...e, url: by.get(e.path) ?? null }));
  } catch {
    return list;
  }
}

export type NewClaim = {
  target_kind: Claim["target_kind"]; target_id: string; target_label: string; field: ClaimField; current_value: string | null;
  proposed_value: string; reason: string; link: string | null; posted_at: string | null;
};

// Stores the proof first (member's private folder), then files the claim. The backend sets the status:
// "question" with no proof, "filed" with proof; it also checks the open-claim limit and deadlines.
export async function fileClaim(userId: string, claimId: string, c: NewClaim, files: File[]): Promise<Result<{ id: string; status: ClaimStatus; expected_by: string | null }>> {
  const evidence: Evidence[] = [];
  for (const [i, f] of files.entries()) {
    const s = await storeFile(userId, `evidence/${claimId}`, i, f);
    if (!s.ok) return s;
    evidence.push({ path: s.data.path!, name: s.data.name, kind: s.data.kind, size: s.data.size });
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("records_file_claim", { p: { id: claimId, ...c, evidence } });
  if (error) return fail(error, "Sending claims");
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string; status?: ClaimStatus; expected_by?: string | null } | null;
  return ok({ id: row?.id ?? claimId, status: row?.status ?? (evidence.length ? "filed" : "question"), expected_by: row?.expected_by ?? null });
}

export async function withdrawClaim(id: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_withdraw_claim", { p_claim: id });
  return error ? fail(error, "Withdrawing claims") : ok(null);
}

export async function appealClaim(id: string, reason: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_appeal_claim", { p_claim: id, p_reason: reason });
  return error ? fail(error, "Appeals") : ok(null);
}

// ---------- Reputation and rights ----------

type RepRow = { rights_level: string | null; accepted_count: number | null; rejected_count: number | null; agreement_rate: number | null;
  open_claims: number | null; votes_today: number | null; account_days: number | null; suspended_until: string | null };
export const NEW_MEMBER: Reputation = { rights: "new", accepted: 0, rejected: 0, agreement: null, openClaims: 0, votesToday: 0, accountDays: 0, suspendedUntil: null };

export async function myReputation(): Promise<{ rep: Reputation; state: Loaded<RepRow>["state"] }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rep: NEW_MEMBER, state: "ok" };
  const r = await loadRows<RepRow>(sb.from("record_reputation")
    .select("rights_level,accepted_count,rejected_count,agreement_rate,open_claims,votes_today,account_days,suspended_until").eq("user_id", u.user.id).limit(1));
  const x = r.rows[0];
  if (!x) return { rep: NEW_MEMBER, state: r.state };
  const rights = (["new", "voter", "trusted", "producer", "staff"].includes(x.rights_level ?? "") ? x.rights_level : "new") as Rights;
  return {
    state: r.state,
    rep: { rights, accepted: Number(x.accepted_count ?? 0), rejected: Number(x.rejected_count ?? 0), agreement: x.agreement_rate == null ? null : Number(x.agreement_rate),
      openClaims: Number(x.open_claims ?? 0), votesToday: Number(x.votes_today ?? 0), accountDays: Number(x.account_days ?? 0), suspendedUntil: x.suspended_until },
  };
}

// ---------- Audit queue ----------

export type AuditItem = Claim & {
  queue_reason: "appeal" | "random" | "high_value" | "data_test"; my_vote: "agree" | "disagree" | "cant_tell" | null;
  recused: boolean; recuse_reason: string | null; locked: boolean; horse_name: string | null; event_name: string | null;
};

export async function auditQueue(limit = 20): Promise<Loaded<AuditItem>> {
  const sb = await supabaseServer();
  const r = await loadRows<AuditItem>(sb.rpc("records_audit_queue", { p_limit: limit }));
  const rows = await Promise.all(r.rows.map(async (x) => ({ ...fixClaim(x), recused: Boolean(x.recused), locked: Boolean(x.locked), evidence: await withLinks(Array.isArray(x.evidence) ? x.evidence : []) })));
  return { rows, state: r.state };
}

export async function castVote(claimId: string, vote: "agree" | "disagree" | "cant_tell", note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("record_votes").insert({ claim_id: claimId, vote, note });
  if (error?.code === "23505") return { ok: false, error: "You already voted on this one." };
  return error ? fail(error, "Voting") : ok(null);
}

export async function decideClaim(claimId: string, outcome: "corrected" | "upheld" | "rejected", reason: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_decide_claim", { p_claim: claimId, p_outcome: outcome, p_reason: reason });
  return error ? fail(error, "Closing claims") : ok(null);
}

// ---------- Member-added results ----------

export type Submission = {
  id: string; method: "photo" | "pdf" | "csv" | "typed"; file_name: string | null; event_name: string | null; rows_count: number;
  pending_count: number; official_count: number; disputed_count: number; trust_level: TrustLevel; official_on: string | null; upload_id: string | null; created_at: string;
};

export async function mySubmissions(): Promise<Loaded<Submission>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<Submission>(sb.from("record_submissions")
    .select("id,method,file_name,event_name,rows_count,pending_count,official_count,disputed_count,trust_level,official_on,upload_id,created_at")
    .eq("filed_by", u.user.id).order("created_at", { ascending: false }).limit(100));
  return { ...r, rows: r.rows.map((s) => ({ ...s, trust_level: asTrust(s.trust_level) ?? 5 })) };
}

export type AddedResults = { submission_id: string; added: number; pending: number; duplicates: number };

// Saves results a member typed or mapped from a sheet. The sheet itself is kept as proof (T4); typed rows
// with no proof come in as T5 (unproven) until proof is added. Verified producers' own events become T2.
export async function addCommunityResults(userId: string, method: "csv" | "typed", event: { id?: string | null; name: string; date: string | null },
  rows: ResultDraft[], file: File | null): Promise<Result<AddedResults>> {
  let stored: { path: string; name: string; size: number } | null = null;
  if (file) {
    const s = await storeFile(userId, `sheets/${crypto.randomUUID()}`, 0, file);
    if (!s.ok) return s;
    stored = { path: s.data.path!, name: s.data.name, size: s.data.size };
  }
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("records_add_results", {
    p_method: method, p_file: stored, p_event: { id: event.id ?? null, name: event.name, date: event.date },
    p_rows: rows.map((r) => ({ line: r.line, horse_name: r.horse, rider: r.rider, owner: r.owner, place: r.place, tie: r.tie, time_text: r.time,
      money: r.money, class_name: r.className, division: r.division, event_date: r.date, event_name: r.event, sire: r.sire, dam: r.dam, reg_no: r.regNo })),
  });
  if (error) return fail(error, "Adding results");
  const row = (Array.isArray(data) ? data[0] : data) as Partial<AddedResults> | null;
  return ok({ submission_id: row?.submission_id ?? "", added: Number(row?.added ?? rows.length), pending: Number(row?.pending ?? rows.length), duplicates: Number(row?.duplicates ?? 0) });
}

// ---------- Producers and event organizers ----------

export type ProducerAccount = { name: string; status: "pending" | "verified" | "rejected"; created_at: string; verified_at: string | null };
export type ProducerEvent = {
  event_id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null; claim_status: "pending" | "verified";
  results_count: number; official_count: number; pending_count: number; disputed_count: number; member_added_count: number; published_at: string | null;
};
export type ProducerDispute = Claim & { event_id: string; event_name: string; horse_name: string | null };
export type EventPick = { id: string; name: string; starts_on: string | null; city: string | null; producer: string | null; my_claim: "pending" | "verified" | "rejected" | null };

export async function producerAccount(): Promise<{ account: ProducerAccount | null; state: Loaded<ProducerAccount>["state"] }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { account: null, state: "ok" };
  const r = await loadRows<ProducerAccount>(sb.from("record_producers").select("name,status,created_at,verified_at").eq("user_id", u.user.id).limit(1));
  return { account: r.rows[0] ?? null, state: r.state };
}

export async function producerEvents(): Promise<Loaded<ProducerEvent>> {
  const sb = await supabaseServer();
  return loadRows<ProducerEvent>(sb.rpc("records_producer_events"));
}

export async function producerDisputes(): Promise<Loaded<ProducerDispute>> {
  const sb = await supabaseServer();
  const r = await loadRows<ProducerDispute>(sb.rpc("records_producer_disputes"));
  return { ...r, rows: r.rows.map(fixClaim) };
}

export async function findEventsToClaim(q: string): Promise<Loaded<EventPick>> {
  const sb = await supabaseServer();
  const term = q.replace(/[%_,()]/g, " ").trim().slice(0, 80);
  if (term.length < 2) return { rows: [], state: "ok" };
  const [ev, mine] = await Promise.all([
    loadRows<Omit<EventPick, "my_claim">>(sb.from("events").select("id,name,starts_on,city,producer").ilike("name", `%${term}%`).order("starts_on", { ascending: false }).limit(20)),
    loadRows<{ event_id: string; status: EventPick["my_claim"] }>(sb.from("event_claims").select("event_id,status").limit(200)),
  ]);
  const by = new Map(mine.rows.map((m) => [m.event_id, m.status]));
  return { rows: ev.rows.map((e) => ({ ...e, my_claim: by.get(e.id) ?? null })), state: ev.state };
}

export async function applyAsProducer(name: string, website: string | null, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("record_producers").insert({ name, website, note, status: "pending" });
  if (error?.code === "23505") return { ok: false, error: "You already asked. We'll let you know when you're checked." };
  return error ? fail(error, "Producer accounts") : ok(null);
}

export async function claimEvent(eventId: string, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("event_claims").insert({ event_id: eventId, note, status: "pending" });
  if (error?.code === "23505") return { ok: false, error: "You already claimed this event." };
  return error ? fail(error, "Claiming events") : ok(null);
}

export async function publishEvent(eventId: string): Promise<Result<number>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("records_publish_event", { p_event: eventId });
  return error ? fail(error, "Publishing results") : ok(Number(data ?? 0));
}

export async function respondToDispute(claimId: string, answer: "confirm" | "correct" | "comment", value: string | null, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_producer_respond", { p_claim: claimId, p_answer: answer, p_value: value, p_note: note });
  return error ? fail(error, "Replying") : ok(null);
}

// ---------- Sires ----------

export type SireSummary = {
  sire_key: string; sire_name: string; reg_no: string | null; foal_year: number | null; offspring_count: number; earners: number;
  total_money: number; last_pulled_at: string | null; coverage_note: string | null;
};
const SIRE_COLS = "sire_key,sire_name,reg_no,foal_year,offspring_count,earners,total_money,last_pulled_at,coverage_note";
const fixSire = (s: SireSummary): SireSummary => ({ ...s, offspring_count: Number(s.offspring_count ?? 0), earners: Number(s.earners ?? 0), total_money: Number(s.total_money ?? 0) });

export async function searchSires(q: string): Promise<Loaded<SireSummary>> {
  const sb = await supabaseServer();
  const term = q.replace(/[%_,()]/g, " ").trim().slice(0, 80);
  let query = sb.from("sire_stats_v").select(SIRE_COLS);
  if (term) query = query.ilike("sire_name", `%${term}%`);
  const r = await loadRows<SireSummary>(query.order("total_money", { ascending: false }).limit(30));
  return { ...r, rows: r.rows.map(fixSire) };
}

export async function getSire(key: string): Promise<{ sire: SireSummary | null; results: SireResult[]; state: Loaded<SireSummary>["state"] }> {
  const sb = await supabaseServer();
  const [s, rs] = await Promise.all([
    loadRows<SireSummary>(sb.from("sire_stats_v").select(SIRE_COLS).eq("sire_key", key).limit(1)),
    loadRows<Record<string, unknown>>(sb.from("sire_offspring_results_v")
      .select("horse_name,record_id,foal_year,dam_name,parentage_trust,event_name,event_date,discipline,division,place,money,trust_level,status,source_label,from_member")
      .eq("sire_key", key).limit(5000)),
  ]);
  const results: SireResult[] = rs.rows.map((r) => ({
    horse: String(r.horse_name ?? "Horse not named"), recordId: (r.record_id as string) ?? null, foalYear: r.foal_year == null ? null : Number(r.foal_year),
    dam: (r.dam_name as string) ?? null, parentageTrust: asTrust(r.parentage_trust) ?? 5, event: String(r.event_name ?? ""), date: (r.event_date as string) ?? null,
    discipline: (r.discipline as string) ?? null, division: (r.division as string) ?? null, place: r.place == null ? null : Number(r.place),
    money: r.money == null ? null : Number(r.money), trust: asTrust(r.trust_level) ?? 5, status: (r.status as RecordStatus) ?? "official",
    source: String(r.source_label ?? "Source not listed"), fromMember: Boolean(r.from_member),
  }));
  return { sire: s.rows[0] ? fixSire(s.rows[0]) : null, results, state: s.state === "ok" ? rs.state : s.state };
}
