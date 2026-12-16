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
// Real backend (migration 20261216120000_horsegpt_horses_results.sql), row security on every table:
//   data_fixes (id, reporter, target_kind 'animal'|'registry_horse'|'event'|'class'|'result'|'rider_profile'|'standing',
//       target_id <= 80, kind 'fix'|'same_horse'|'merge'|'wrong_pedigree'|'wrong_result'|'hide_name'|'other', field,
//       suggested_value <= 500, other_target_id, note <= 1000, status 'open'|'accepted'|'rejected'|'done', reviewed_by,
//       reviewed_at, review_note, created_at). Members insert and read their own; event runners read fixes on their events;
//       admins decide with admin_review_fix(p_fix, p_status, p_note).  = "This is wrong" claims.
//       The claim's label, current value, reason, link, posted date and proof paths are kept in note, one per line.
//   app_runs (member-added runs, private by default, verification 'unverified'|'pending'|'verified'|'rejected').
//       = results a member types or maps from a sheet; one batch = the rows saved together (same created_at).
//   producer_applications (user_id, profile_id, org_name, about, website https only, status 'pending'|'approved'|'rejected').
//   events (owner_id, name, starts_on, ends_on, city), results (event_id, status), result_uploads (event_id, status,
//       published_at) and publish_upload(p_upload, p_force) for a producer's own events.
// NOT in the backend (the screens say "not switched on yet"; names kept so the checker lists them):
//   votes, reputation / rights levels and the audit queue (record_votes, record_reputation, records_audit_queue),
//   withdrawing and appealing a claim (records_withdraw_claim, records_appeal_claim), member claims to run an event
//   (event_claims), producer replies to claims (records_producer_respond), sire summaries (sire_stats_v,
//   sire_offspring_results_v), and community trust levels T1 to T5 stored per record.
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

// ---------- Claims (data_fixes) ----------

export type Evidence = { path: string; name: string; kind: string; size: number; url?: string | null };
export type Claim = {
  id: string; target_kind: "result" | "horse" | "parentage" | "event"; target_id: string; target_label: string; field: ClaimField;
  current_value: string | null; proposed_value: string | null; reason: string | null; link: string | null; evidence: Evidence[];
  status: ClaimStatus; posted_at: string | null; expected_by: string | null; decided_at: string | null; decision_reason: string | null;
  appealed: boolean; votes_agree: number; votes_disagree: number; votes_cant_tell: number; created_at: string;
};
export type ClaimEvent = { claim_id: string; at: string; kind: string; note: string | null; by_label: string | null };

type FixRow = { id: string; target_kind: string; target_id: string; kind: string; field: string | null; suggested_value: string | null;
  note: string | null; status: string; reviewed_at: string | null; review_note: string | null; created_at: string };
const FIX_COLS = "id,target_kind,target_id,kind,field,suggested_value,note,status,reviewed_at,review_note,created_at";
const NOTE_KEYS = { label: "About", current: "Was", reason: "Why", link: "Link", posted: "Posted", proof: "Proof" } as const;

// The claim's extra parts, one "Key: value" line each, in data_fixes.note (1000 letters at most).
function packNote(c: { target_label: string; current_value: string | null; reason: string | null; link: string | null; posted_at: string | null }, proof: Evidence[]) {
  const line = (k: string, v: string | null | undefined) => (v ? `${k}: ${v.replace(/\s+/g, " ").trim()}` : null);
  const proofLine = proof.length ? `${NOTE_KEYS.proof}: ${proof.map((e) => `${e.path}|${e.kind}|${e.size}`).join(" ; ")}` : null;
  const head = [line(NOTE_KEYS.label, c.target_label.slice(0, 200)), line(NOTE_KEYS.current, c.current_value?.slice(0, 120)), line(NOTE_KEYS.link, c.link),
    line(NOTE_KEYS.posted, c.posted_at), proofLine].filter(Boolean).join("\n");
  const room = 1000 - head.length - 6;
  return [head, c.reason ? line(NOTE_KEYS.reason, c.reason.slice(0, Math.max(0, room))) : null].filter(Boolean).join("\n").slice(0, 1000);
}
function unpackNote(note: string | null) {
  const get = (k: string) => (note ?? "").split("\n").find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? null;
  const proof = (get(NOTE_KEYS.proof) ?? "").split(" ; ").filter(Boolean).map((x): Evidence => {
    const [path, kind, size] = x.split("|");
    return { path, name: path.split("/").pop()?.replace(/^\d+-/, "") ?? "file", kind: kind || "file", size: Number(size) || 0 };
  });
  return { label: get(NOTE_KEYS.label), current: get(NOTE_KEYS.current), reason: get(NOTE_KEYS.reason), link: get(NOTE_KEYS.link), posted: get(NOTE_KEYS.posted), proof };
}
// Rows from a claims function that returns the full claim shape (the audit queue, when it exists).
const fixClaim = <T extends Claim>(c: T): T => ({ ...c, evidence: Array.isArray(c.evidence) ? c.evidence : [], appealed: Boolean(c.appealed),
  votes_agree: Number(c.votes_agree ?? 0), votes_disagree: Number(c.votes_disagree ?? 0), votes_cant_tell: Number(c.votes_cant_tell ?? 0) });
const STATUS_OF: Record<string, ClaimStatus> = { accepted: "corrected", done: "corrected", rejected: "rejected" };
function toClaim(f: FixRow): Claim {
  const n = unpackNote(f.note);
  const kind: Claim["target_kind"] = f.kind === "wrong_pedigree" ? "parentage" : f.target_kind === "result" ? "result" : f.target_kind === "event" ? "event" : "horse";
  return {
    id: f.id, target_kind: kind, target_id: f.target_id, target_label: n.label ?? f.target_id, field: (f.field ?? "not_real") as ClaimField,
    current_value: n.current, proposed_value: f.suggested_value, reason: n.reason, link: n.link, evidence: n.proof,
    status: STATUS_OF[f.status] ?? (n.proof.length || n.link ? "filed" : "question"), posted_at: n.posted, expected_by: null,
    decided_at: f.reviewed_at, decision_reason: f.review_note, appealed: false, votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, created_at: f.created_at,
  };
}

export async function myClaims(): Promise<Loaded<Claim>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("reporter", u.user.id).order("created_at", { ascending: false }).limit(200));
  return { ...r, rows: r.rows.map(toClaim) };
}

export async function getClaim(id: string): Promise<{ claim: Claim | null; events: ClaimEvent[]; state: Loaded<Claim>["state"] }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { claim: null, events: [], state: "ok" };
  const sb = await supabaseServer();
  const c = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("id", id).limit(1));
  const claim = c.rows[0] ? toClaim(c.rows[0]) : null;
  if (!claim) return { claim: null, events: [], state: c.state };
  claim.evidence = await withLinks(claim.evidence);
  // The backend keeps when it was sent and when it was decided; that is the whole timeline.
  const events: ClaimEvent[] = [{ claim_id: id, at: claim.created_at, kind: claim.status === "question" ? "question" : "filed", note: null, by_label: null }];
  if (claim.decided_at) events.push({ claim_id: id, at: claim.decided_at, kind: "decided", note: claim.decision_reason, by_label: "A reviewer" });
  return { claim, events, state: c.state };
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

const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
// Our record kinds -> data_fixes.target_kind / kind. A horse page id is "a-<uuid>"; anything else is a registry id.
function fixTarget(c: NewClaim): { target_kind: string; target_id: string; kind: string } {
  const id = c.target_id.replace(/^a-/, "").slice(0, 80);
  if (c.target_kind === "result") return { target_kind: "result", target_id: id, kind: "wrong_result" };
  if (c.target_kind === "event") return { target_kind: "event", target_id: id, kind: c.field === "not_real" ? "other" : "fix" };
  const horse = isUuid(id) ? "animal" : "registry_horse";
  return { target_kind: horse, target_id: id, kind: c.target_kind === "parentage" ? "wrong_pedigree" : c.field === "not_real" ? "other" : "fix" };
}

// Stores the proof first (member's private folder), then files the claim as a data_fixes row for a person to review.
export async function fileClaim(userId: string, claimId: string, c: NewClaim, files: File[]): Promise<Result<{ id: string; status: ClaimStatus; expected_by: string | null }>> {
  const evidence: Evidence[] = [];
  for (const [i, f] of files.entries()) {
    const s = await storeFile(userId, `evidence/${claimId}`, i, f);
    if (!s.ok) return s;
    evidence.push({ path: s.data.path!, name: s.data.name, kind: s.data.kind, size: s.data.size });
  }
  const t = fixTarget(c);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("data_fixes").insert({
    target_kind: t.target_kind, target_id: t.target_id, kind: t.kind, field: c.field, suggested_value: c.proposed_value.slice(0, 500),
    note: packNote(c, evidence),
  }).select("id").single();
  if (error) return fail(error, "Sending claims");
  return ok({ id: (data as { id: string } | null)?.id ?? claimId, status: evidence.length || c.link ? "filed" : "question", expected_by: null });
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

// Staff (admins) close a claim with admin_review_fix. Trusted community auditors are not in the backend yet.
export async function decideClaim(claimId: string, outcome: "corrected" | "upheld" | "rejected", reason: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  // corrected = the fix was made; upheld (the record stays) and rejected both close the claim as rejected.
  const { error } = await sb.rpc("admin_review_fix", { p_fix: claimId, p_status: outcome === "corrected" ? "done" : "rejected", p_note: reason });
  return error ? fail(error, "Closing claims") : ok(null);
}

// ---------- Member-added results ----------

export type Submission = {
  id: string; method: "photo" | "pdf" | "csv" | "typed"; file_name: string | null; event_name: string | null; rows_count: number;
  pending_count: number; official_count: number; disputed_count: number; trust_level: TrustLevel; official_on: string | null; upload_id: string | null; created_at: string;
};

type RunRow = { id: string; event_name: string | null; source: string; proof_path: string | null; verification: string; upload_id: string | null; created_at: string };

// One submission = the runs saved together (one insert shares one created_at).
export async function mySubmissions(): Promise<Loaded<Submission>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<RunRow>(sb.from("app_runs").select("id,event_name,source,proof_path,verification,upload_id,created_at")
    .eq("owner_id", u.user.id).order("created_at", { ascending: false }).limit(2000));
  const groups = new Map<string, RunRow[]>();
  for (const x of r.rows) groups.set(x.created_at, [...(groups.get(x.created_at) ?? []), x]);
  const rows = [...groups.values()].slice(0, 100).map((g): Submission => {
    const first = g[0];
    const file = first.proof_path?.split("/").pop()?.replace(/^\d+-/, "") ?? null;
    const method: Submission["method"] = first.source === "photo" ? "photo" : file && /\.(csv|xlsx?|tsv)$/i.test(file) ? "csv" : file && /\.pdf$/i.test(file) ? "pdf" : "typed";
    return {
      id: first.id, method, file_name: file, event_name: first.event_name, rows_count: g.length,
      pending_count: g.filter((x) => x.verification === "unverified" || x.verification === "pending").length,
      official_count: g.filter((x) => x.verification === "verified").length, disputed_count: g.filter((x) => x.verification === "rejected").length,
      trust_level: (first.proof_path ? 4 : 5) as TrustLevel, official_on: null, upload_id: first.upload_id, created_at: first.created_at,
    };
  });
  return { state: r.state, rows };
}

export type AddedResults = { submission_id: string; added: number; pending: number; duplicates: number };

// Saves results a member typed or mapped from a sheet as their own runs (app_runs, private, "unverified").
// The sheet itself is kept as proof. Owner, sire, dam and registration number go in the run's notes.
export async function addCommunityResults(userId: string, method: "csv" | "typed", event: { id?: string | null; name: string; date: string | null },
  rows: ResultDraft[], file: File | null): Promise<Result<AddedResults>> {
  let stored: { path: string; name: string; size: number } | null = null;
  if (file) {
    const s = await storeFile(userId, `sheets/${crypto.randomUUID()}`, 0, file);
    if (!s.ok) return s;
    stored = { path: s.data.path!, name: s.data.name, size: s.data.size };
  }
  const sb = await supabaseServer();
  const evId = event.id && isUuid(event.id) ? event.id : null;
  const payload = rows.map((r) => ({
    horse_name: r.horse.slice(0, 120), rider_name: r.rider?.slice(0, 120) ?? null, event_id: evId,
    event_name: (r.event || event.name || "").slice(0, 160) || null, class_name: r.className?.slice(0, 120) ?? null, division: r.division?.slice(0, 20) ?? null,
    run_on: r.date ?? event.date, time_text: r.time?.slice(0, 20) ?? null, place: r.place, money_cents: r.money == null ? 0 : Math.round(r.money * 100),
    source: "typed", proof_path: stored?.path ?? null, visibility: "private",
    notes: [r.owner && `Owner: ${r.owner}`, r.sire && `Sire: ${r.sire}`, r.dam && `Dam: ${r.dam}`, r.regNo && `Reg: ${r.regNo}`, r.tie && "Tie", `Line ${r.line} (${method})`]
      .filter(Boolean).join("; ").slice(0, 1000),
  }));
  const { data, error } = await sb.from("app_runs").insert(payload).select("id");
  if (error) return fail(error, "Adding results");
  const ids = ((data ?? []) as { id: string }[]).map((d) => d.id);
  return ok({ submission_id: ids[0] ?? "", added: ids.length, pending: ids.length, duplicates: 0 });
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
  const r = await loadRows<{ org_name: string; status: string; created_at: string; reviewed_at: string | null }>(
    sb.from("producer_applications").select("org_name,status,created_at,reviewed_at").eq("user_id", u.user.id).order("created_at", { ascending: false }).limit(1));
  const x = r.rows[0];
  return { state: r.state, account: x ? { name: x.org_name, status: x.status === "approved" ? "verified" : (x.status as "pending" | "rejected"), created_at: x.created_at,
    verified_at: x.status === "approved" ? x.reviewed_at : null } : null };
}

// The producer's own events (events.owner_id) with result counts and the last publish.
export async function producerEvents(): Promise<Loaded<ProducerEvent>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const ev = await loadRows<{ id: string; name: string; starts_on: string | null; ends_on: string | null; city: string | null }>(
    sb.from("events").select("id,name,starts_on,ends_on,city").eq("owner_id", u.user.id).order("starts_on", { ascending: false }).limit(100));
  const ids = ev.rows.map((e) => e.id);
  if (!ids.length) return { rows: [], state: ev.state };
  const [res, ups, fixes] = await Promise.all([
    loadRows<{ event_id: string; status: string }>(sb.from("results").select("event_id,status").in("event_id", ids).limit(20000)),
    loadRows<{ event_id: string; published_at: string | null }>(sb.from("result_uploads").select("event_id,published_at").in("event_id", ids).not("published_at", "is", null)),
    loadRows<{ target_id: string }>(sb.from("data_fixes").select("target_id").eq("target_kind", "event").eq("status", "open").in("target_id", ids)),
  ]);
  return {
    state: ev.state,
    rows: ev.rows.map((e) => {
      const r = res.rows.filter((x) => x.event_id === e.id);
      const pub = ups.rows.filter((x) => x.event_id === e.id).map((x) => x.published_at as string).sort().pop() ?? null;
      return { event_id: e.id, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, city: e.city, claim_status: "verified",
        results_count: r.length, official_count: r.filter((x) => x.status === "official" || x.status === "corrected").length,
        pending_count: r.filter((x) => x.status === "unofficial").length, disputed_count: fixes.rows.filter((x) => x.target_id === e.id).length,
        member_added_count: 0, published_at: pub };
    }),
  };
}

// "This is wrong" claims about the producer's own events (row security shows event fixes to whoever runs the event).
export async function producerDisputes(): Promise<Loaded<ProducerDispute>> {
  const sb = await supabaseServer();
  const ev = await producerEvents();
  const ids = ev.rows.map((e) => e.event_id);
  if (!ids.length) return { rows: [], state: ev.state };
  const r = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("target_kind", "event").in("target_id", ids).order("created_at", { ascending: false }).limit(200));
  return { state: r.state, rows: r.rows.map((f) => ({ ...toClaim(f), event_id: f.target_id, event_name: ev.rows.find((e) => e.event_id === f.target_id)?.name ?? "", horse_name: null })) };
}

export async function findEventsToClaim(q: string): Promise<Loaded<EventPick>> {
  const sb = await supabaseServer();
  const term = q.replace(/[%_,()]/g, " ").trim().slice(0, 80);
  if (term.length < 2) return { rows: [], state: "ok" };
  const [ev, mine] = await Promise.all([
    loadRows<{ id: string; name: string; starts_on: string | null; city: string | null }>(sb.from("events").select("id,name,starts_on,city").ilike("name", `%${term}%`).order("starts_on", { ascending: false }).limit(20)),
    loadRows<{ event_id: string; status: EventPick["my_claim"] }>(sb.from("event_claims").select("event_id,status").limit(200)),
  ]);
  const by = new Map(mine.rows.map((m) => [m.event_id, m.status]));
  return { rows: ev.rows.map((e) => ({ ...e, producer: null, my_claim: by.get(e.id) ?? null })), state: ev.state };
}

export async function applyAsProducer(name: string, website: string | null, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const https = website && /^https:\/\/\S+$/.test(website) ? website : null;
  const about = [note, website && !https ? `Website: ${website}` : null].filter(Boolean).join("\n").slice(0, 2000) || null;
  const { error } = await sb.from("producer_applications").insert({ org_name: name, website: https, about });
  if (error?.code === "23505") return { ok: false, error: "You already asked. We'll let you know when you're checked." };
  return error ? fail(error, "Producer accounts") : ok(null);
}

export async function claimEvent(eventId: string, note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("event_claims").insert({ event_id: eventId, note, status: "pending" });
  if (error?.code === "23505") return { ok: false, error: "You already claimed this event." };
  return error ? fail(error, "Claiming events") : ok(null);
}

// Publishes every results upload of the event that isn't published yet (publish_upload checks the producer runs it).
export async function publishEvent(eventId: string): Promise<Result<number>> {
  const sb = await supabaseServer();
  const ups = await loadRows<{ id: string }>(sb.from("result_uploads").select("id").eq("event_id", eventId).is("published_at", null).is("revoked_at", null).limit(50));
  if (ups.state !== "ok") return { ok: false, error: "Publishing results didn't go through. Check your signal and try again." };
  let n = 0;
  for (const u of ups.rows) {
    const { data, error } = await sb.rpc("publish_upload", { p_upload: u.id, p_force: false });
    if (error) return fail(error, "Publishing results");
    n += Number(data ?? 0);
  }
  return ok(n);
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
