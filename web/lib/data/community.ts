import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { asTrust, type ClaimField, type ClaimStatus, type RecordStatus, type Reputation, type Rights, type SireResult, type TrustLevel } from "@/lib/community-core";
import type { ResultDraft } from "@/lib/csv-results";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";
import { BUCKET, type Result, type UploadFile } from "@features/uploads-documents/server";
import { createUpload } from "@features/uploads-documents/server";
import { kindOf } from "@features/uploads-documents/server";
import { storeFile } from "@features/uploads-documents/server";

import { need } from "../../src/core/data/need.ts";
import { fail, ok } from "./community-shared";
import { producerEvents } from "./community-producer";

export { searchSires, getSire } from "./community-sires";
export type { SireSummary } from "./community-sires";
export { producerAccount, producerEvents, findEventsToClaim, applyAsProducer, claimEvent, publishEvent, respondToDispute } from "./community-producer";
export type { ProducerAccount, ProducerEvent, EventPick } from "./community-producer";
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
// Migration 20261216230000_horsegpt_screen_gaps.sql adds the rest, all used below:
//   data_fixes + label, current_value, reason, link, evidence (upload ids), trust_level, appeal_of, producer_answer,
//   producer_note, status 'withdrawn'; record_vote(p_fix, p_vote, p_note), records_audit_queue(p_limit),
//   records_withdraw_claim(p_fix), records_appeal_claim(p_fix, p_reason, p_link, p_evidence), records_producer_respond(p_fix,
//   p_answer, p_note), records_claim_timeline(p_fix), my_record_trust(), record_reputation (accepted, rejected, votes),
//   event_claim_submit(p_event, p_role, p_proof_link, p_note) + event_claims, and the views sire_stats_v and
//   sire_offspring_results_v (only T1 to T4 parentage and official or corrected results count).
// Storage: private bucket `records`: evidence at <user id>/evidence/<claim id>/<n>-<name>,
//          results sheets at <user id>/sheets/<sheet id>/<n>-<name>.


// ---------- Claims (data_fixes) ----------

export type Evidence = { path: string; name: string; kind: string; size: number; url?: string | null };
export type Claim = {
  id: string; target_kind: "result" | "horse" | "parentage" | "event" | "person"; target_id: string; target_label: string; field: ClaimField;
  current_value: string | null; proposed_value: string | null; reason: string | null; link: string | null; evidence: Evidence[];
  status: ClaimStatus; posted_at: string | null; expected_by: string | null; decided_at: string | null; decision_reason: string | null;
  appealed: boolean; votes_agree: number; votes_disagree: number; votes_cant_tell: number; created_at: string;
};
export type ClaimEvent = { claim_id: string; at: string; kind: string; note: string | null; by_label: string | null };

type FixRow = { id: string; target_kind: string; target_id: string; kind: string; field: string | null; suggested_value: string | null;
  note: string | null; label: string | null; current_value: string | null; reason: string | null; link: string | null; evidence: string[] | null;
  trust_level: number | null; appeal_of: string | null; status: string; reviewed_at: string | null; review_note: string | null; created_at: string };
const FIX_COLS = "id,target_kind,target_id,kind,field,suggested_value,note,label,current_value,reason,link,evidence,trust_level,appeal_of,status,reviewed_at,review_note,created_at";
// The date the result was posted is the one part with no column of its own: it stays a "Posted:" line in note.
const NOTE_KEYS = { label: "About", current: "Was", reason: "Why", link: "Link", posted: "Posted", proof: "Proof" } as const;

// Only the posted date has no column of its own: it stays a "Posted:" line in note. Older claims (filed before the
// columns existed) kept every part in note, so those lines are still read when a column is empty.
function packNote(c: { posted_at: string | null }) {
  return c.posted_at ? `${NOTE_KEYS.posted}: ${c.posted_at}`.slice(0, 1000) : null;
}
function unpackNote(note: string | null) {
  const get = (k: string) => (note ?? "").split("\n").find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? null;
  const proof = (get(NOTE_KEYS.proof) ?? "").split(" ; ").filter(Boolean).map((x): Evidence => {
    const [path = "", kind, size] = x.split("|");
    return { path, name: path.split("/").pop()?.replace(/^\d+-/, "") ?? "file", kind: kind || "file", size: Number(size) || 0 };
  });
  return { label: get(NOTE_KEYS.label), current: get(NOTE_KEYS.current), reason: get(NOTE_KEYS.reason), link: get(NOTE_KEYS.link), posted: get(NOTE_KEYS.posted), proof };
}
// Rows from a claims function that returns the full claim shape (the audit queue, when it exists).
const fixClaim = <T extends Claim>(c: T): T => ({ ...c, evidence: Array.isArray(c.evidence) ? c.evidence : [], appealed: Boolean(c.appealed),
  votes_agree: Number(c.votes_agree ?? 0), votes_disagree: Number(c.votes_disagree ?? 0), votes_cant_tell: Number(c.votes_cant_tell ?? 0) });
const STATUS_OF: Record<string, ClaimStatus> = { accepted: "corrected", done: "corrected", rejected: "rejected", withdrawn: "withdrawn" };
const KIND_OF: Partial<Record<string, Claim["target_kind"]>> = { result: "result", event: "event", rider_profile: "person" };
const claimKind = (f: { kind: string; target_kind: string }): Claim["target_kind"] => f.kind === "wrong_pedigree" ? "parentage" : KIND_OF[f.target_kind] ?? "horse";
function toClaim(f: FixRow, files: Evidence[] = [], appealed = false): Claim {
  const n = unpackNote(f.note);
  const evidence = files.length ? files : n.proof;
  const link = f.link ?? n.link;
  return {
    id: f.id, target_kind: claimKind(f), target_id: f.target_id, target_label: f.label ?? n.label ?? f.target_id, field: (f.field ?? "not_real") as ClaimField,
    current_value: f.current_value ?? n.current, proposed_value: f.suggested_value, reason: f.reason ?? n.reason, link, evidence,
    status: STATUS_OF[f.status] ?? (f.appeal_of ? "appealed" : evidence.length || (f.evidence ?? []).length || link ? "filed" : "question"), posted_at: n.posted, expected_by: null,
    decided_at: f.reviewed_at, decision_reason: f.review_note, appealed, votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, created_at: f.created_at,
  };
}

// The files attached as proof: the member's own uploads (data_fixes.evidence holds their ids).
async function proofFiles(ids: string[]): Promise<Map<string, Evidence>> {
  const out = new Map<string, Evidence>();
  if (!ids.length) return out;
  const sb = await supabaseServer();
  const r = await loadRows<{ id: string; file_path: string | null; file_name: string | null; mime_type: string; size_bytes: number | null }>(
    sb.from("uploads").select("id,file_path,file_name,mime_type,size_bytes").in("id", ids.slice(0, 200)));
  for (const u of r.rows) out.set(u.id, { path: u.file_path ?? "", name: u.file_name ?? "File", kind: kindOf(u.mime_type, u.file_name ?? ""), size: Number(u.size_bytes ?? 0) });
  return out;
}
const filesOf = (f: FixRow, by: Map<string, Evidence>): Evidence[] => (f.evidence ?? []).map((id) => by.get(id)).filter((e): e is Evidence => Boolean(e && e.path));

export async function myClaims(): Promise<Loaded<Claim>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  const r = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("reporter", u.user.id).order("created_at", { ascending: false }).limit(200));
  const ids = r.rows.map((x) => x.id);
  const appeals = ids.length ? await loadRows<{ appeal_of: string }>(sb.from("data_fixes").select("appeal_of").in("appeal_of", ids)) : { rows: [] as { appeal_of: string }[] };
  const appealed = new Set(appeals.rows.map((a) => a.appeal_of));
  const by = await proofFiles(r.rows.flatMap((x) => x.evidence ?? []));
  return { ...r, rows: r.rows.map((x) => toClaim(x, filesOf(x, by), appealed.has(x.id))) };
}

export async function getClaim(id: string): Promise<{ claim: Claim | null; events: ClaimEvent[]; state: Loaded<Claim>["state"] }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { claim: null, events: [], state: "ok" };
  const sb = await supabaseServer();
  const c = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("id", id).limit(1));
  const row = c.rows[0];
  if (!row) return { claim: null, events: [], state: c.state };
  const [by, appeal, tl] = await Promise.all([
    proofFiles(row.evidence ?? []),
    loadRows<{ id: string }>(sb.from("data_fixes").select("id").eq("appeal_of", id).limit(1)),
    loadRows<{ action: string; actor_name: string | null; note: string | null; at: string }>(sb.rpc("records_claim_timeline", { p_fix: id })),
  ]);
  const claim = toClaim(row, filesOf(row, by), appeal.rows.length > 0);
  claim.evidence = await withLinks(claim.evidence);
  // The backend keeps the whole timeline (filed, votes, producer, decision, appeal). If it can't be read, fall back to the two dates on the claim.
  const events: ClaimEvent[] = tl.state === "ok" && tl.rows.length
    ? tl.rows.map((e) => ({ claim_id: id, at: e.at, kind: e.action, note: e.note, by_label: e.actor_name }))
    : [{ claim_id: id, at: claim.created_at, kind: claim.status === "question" ? "question" : "filed", note: null, by_label: null },
      ...(claim.decided_at ? [{ claim_id: id, at: claim.decided_at, kind: "decided", note: claim.decision_reason, by_label: "A reviewer" }] : [])];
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
  if (c.target_kind === "person") return { target_kind: "rider_profile", target_id: id, kind: "merge" };
  const horse = isUuid(id) ? "animal" : "registry_horse";
  return { target_kind: horse, target_id: id, kind: c.target_kind === "parentage" ? "wrong_pedigree" : c.field === "not_real" ? "other" : "fix" };
}

// Stores the proof first (member's private folder, registered as uploads), then files the claim as a data_fixes row for a person to review.
export async function fileClaim(userId: string, claimId: string, c: NewClaim, files: File[]): Promise<Result<{ id: string; status: ClaimStatus; expected_by: string | null }>> {
  const stored: UploadFile[] = [];
  for (const [i, f] of files.entries()) {
    const s = await storeFile(userId, `evidence/${claimId}`, i, f);
    if (!s.ok) return s;
    stored.push(s.data);
  }
  const reg = stored.length ? await createUpload(claimId, stored, "other") : null;
  if (reg && !reg.ok) return reg;
  const t = fixTarget(c);
  const sb = await supabaseServer();
  const { data, error } = await sb.from("data_fixes").insert({
    target_kind: t.target_kind, target_id: t.target_id, kind: t.kind, field: c.field, suggested_value: c.proposed_value.slice(0, 500),
    label: c.target_label.slice(0, 120), current_value: c.current_value?.slice(0, 500) ?? null, reason: c.reason?.slice(0, 280) || null,
    link: c.link && /^https?:\/\/\S+$/.test(c.link) ? c.link.slice(0, 1000) : null, evidence: reg?.data.map((r) => r.uploadId) ?? [],
    note: packNote(c),
  }).select("id").single();
  if (error) return fail(error, "Sending claims");
  return ok({ id: (data as { id: string } | null)?.id ?? claimId, status: stored.length || c.link ? "filed" : "question", expected_by: null });
}

export async function withdrawClaim(id: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_withdraw_claim", { p_fix: id });
  return error ? fail(error, "Withdrawing claims") : ok(null);
}

export async function appealClaim(id: string, reason: string): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("records_appeal_claim", { p_fix: id, p_reason: reason });
  return error ? fail(error, "Appeals") : ok(null);
}

// ---------- Reputation and rights ----------

type RepRow = { accepted: number | null; rejected: number | null; withdrawn: number | null; votes: number | null; open_claims: number | null;
  rights_level: number | null; appeal_banned_until: string | null };
export const NEW_MEMBER: Reputation = { rights: "new", accepted: 0, rejected: 0, agreement: null, openClaims: 0, votesToday: 0, accountDays: 0, suspendedUntil: null };
// record_reputation holds the counts; my_record_trust() adds the rights level (1 new, 2 can vote, 3 trusted auditor, 4 staff).
const RIGHTS_OF: Record<number, Rights> = { 1: "new", 2: "voter", 3: "trusted", 4: "staff" };

export async function myReputation(): Promise<{ rep: Reputation; state: Loaded<RepRow>["state"] }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rep: NEW_MEMBER, state: "ok" };
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [r, rep, votes, acct] = await Promise.all([
    loadRows<RepRow>(sb.rpc("my_record_trust")),
    loadRows<{ accepted: number; rejected: number }>(sb.from("record_reputation").select("accepted,rejected").eq("user_id", u.user.id).limit(1)),
    sb.from("record_votes").select("fix_id", { count: "exact", head: true }).eq("voter", u.user.id).gte("updated_at", since),
    loadRows<{ created_at: string }>(sb.from("accounts").select("created_at").eq("user_id", u.user.id).limit(1)),
  ]);
  const x = r.rows[0];
  if (!x) return { rep: NEW_MEMBER, state: r.state };
  const rd = rep.rows[0];
  const accepted = Number(rd?.accepted ?? x.accepted ?? 0), rejected = Number(rd?.rejected ?? x.rejected ?? 0);
  const made = acct.rows[0]?.created_at ? Math.max(0, Math.floor((Date.now() - new Date(acct.rows[0].created_at).getTime()) / 86_400_000)) : 0;
  return {
    state: r.state,
    rep: { rights: RIGHTS_OF[Number(x.rights_level ?? 1)] ?? "new", accepted, rejected, agreement: accepted + rejected ? accepted / (accepted + rejected) : null,
      openClaims: Number(x.open_claims ?? 0), votesToday: votes.count ?? 0, accountDays: made, suspendedUntil: x.appeal_banned_until },
  };
}

// ---------- Audit queue ----------

export type AuditItem = Claim & {
  queue_reason: "appeal" | "random" | "high_value" | "data_test"; my_vote: "agree" | "disagree" | "cant_tell" | null;
  recused: boolean; recuse_reason: string | null; locked: boolean; horse_name: string | null; event_name: string | null;
};

type QueueRow = { fix_id: string; target_kind: string; target_id: string; kind: string; field: string | null; label: string | null; current_value: string | null;
  suggested_value: string | null; reason: string | null; link: string | null; has_evidence: boolean; trust_level: number; is_appeal: boolean; producer_answer: string | null;
  agree: number; disagree: number; cant_tell: number; my_vote: string | null; created_at: string };

// Open claims by other members on horses the member can see and holds no role on (the backend leaves out claims they are recused from).
export async function auditQueue(limit = 20): Promise<Loaded<AuditItem>> {
  const sb = await supabaseServer();
  const r = await loadRows<QueueRow>(sb.rpc("records_audit_queue", { p_limit: limit }));
  const rows = r.rows.map((q): AuditItem => {
    return {
      id: q.fix_id, target_kind: claimKind(q), target_id: q.target_id, target_label: q.label ?? q.target_id, field: (q.field ?? "not_real") as ClaimField, current_value: q.current_value,
      proposed_value: q.suggested_value, reason: q.reason, link: q.link, evidence: [], status: q.is_appeal ? "appealed" : q.has_evidence || q.link ? "filed" : "question",
      posted_at: null, expected_by: null, decided_at: null, decision_reason: null, appealed: q.is_appeal, votes_agree: Number(q.agree ?? 0),
      votes_disagree: Number(q.disagree ?? 0), votes_cant_tell: Number(q.cant_tell ?? 0), created_at: q.created_at,
      queue_reason: q.is_appeal ? "appeal" : "random", my_vote: (q.my_vote as AuditItem["my_vote"]) ?? null, recused: false, recuse_reason: null, locked: false,
      horse_name: q.target_kind === "animal" || q.target_kind === "registry_horse" ? q.label : null, event_name: q.target_kind === "event" ? q.label : null,
    };
  });
  return { rows, state: r.state };
}

export async function castVote(claimId: string, vote: "agree" | "disagree" | "cant_tell", note: string | null): Promise<Result<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("record_vote", { p_fix: claimId, p_vote: vote, p_note: note });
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
    const first = need(g[0], "g[0]");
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
    source: "typed", proof_path: stored?.path ?? null,
    notes: [r.owner && `Owner: ${r.owner}`, r.sire && `Sire: ${r.sire}`, r.dam && `Dam: ${r.dam}`, r.regNo && `Reg: ${r.regNo}`, r.tie && "Tie", `Line ${r.line} (${method})`]
      .filter(Boolean).join("; ").slice(0, 1000),
  }));
  const { data, error } = await sb.from("app_runs").insert(payload).select("id");
  if (error) return fail(error, "Adding results");
  const ids = ((data ?? []) as { id: string }[]).map((d) => d.id);
  return ok({ submission_id: ids[0] ?? "", added: ids.length, pending: ids.length, duplicates: 0 });
}

export type ProducerDispute = Claim & { event_id: string; event_name: string; horse_name: string | null };
// "This is wrong" claims about the producer's own events (row security shows event fixes to whoever runs the event).
export async function producerDisputes(): Promise<Loaded<ProducerDispute>> {
  const sb = await supabaseServer();
  const ev = await producerEvents();
  const ids = ev.rows.map((e) => e.event_id);
  if (!ids.length) return { rows: [], state: ev.state };
  const r = await loadRows<FixRow>(sb.from("data_fixes").select(FIX_COLS).eq("target_kind", "event").in("target_id", ids).order("created_at", { ascending: false }).limit(200));
  return { state: r.state, rows: r.rows.map((f) => ({ ...toClaim(f), event_id: f.target_id, event_name: ev.rows.find((e) => e.event_id === f.target_id)?.name ?? "", horse_name: null })) };
}

