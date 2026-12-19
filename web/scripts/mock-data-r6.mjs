// Dev-only sample data for the community records screens (claims, audit queue, producer dashboard,
// added results, sire pages), used by mock-supabase.mjs. Made-up horses, events and people only.
// Served as the real tables: data_fixes (claims), app_runs (member-added results), producer_applications, and the
// producer's own events with results and result_uploads; publish_upload and admin_review_fix are the real functions.
// Votes, reputation, the audit queue, sire summaries, event claims and producer replies are not in the backend: the mock
// answers those names "not found" like the backend does, and the screens show "not switched on yet".
//   GET /__r6?mode=normal|empty|missing|fail|new   switches what the tables return (new = a brand-new member)
import { setRows, rows } from "./mock-real.mjs";

const ME = "00000000-0000-4000-8000-000000000001";
const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
const ymd = (d) => day(d).slice(0, 10);
let mode = "normal";

const ev = (path, name, kind, size) => ({ path: `${ME}/evidence/${path}/${name}`, name, kind, size });

function seed() {
  const claims = [
    { id: "c0000000-0000-4000-8000-000000000001", filed_by: ME, target_kind: "result", target_id: "r1", target_label: "SAMPLE NOBLE GROVE · Sample: Winter Series barrel race · Open 4D",
      field: "placing", current_value: "3rd", proposed_value: "T-2nd", reason: "The posted results show a tie for 2nd with the 15.301. The secretary's sheet is attached.",
      link: "https://example.test/sample-winter-series-results", evidence: [ev("c1", "winter-series-posted-results.jpg", "photo", 2_140_000)], status: "in_review", posted_at: ymd(-9),
      expected_by: ymd(5), decided_at: null, decision_reason: null, appealed: false, votes_agree: 2, votes_disagree: 0, votes_cant_tell: 1, created_at: day(-3) },
    { id: "c0000000-0000-4000-8000-000000000002", filed_by: ME, target_kind: "result", target_id: "r2", target_label: "MORNING MESA · Sample weekend jackpot · 2D",
      field: "money", current_value: "$450", proposed_value: "$540", reason: "Check stub says $540.", link: null, evidence: [], status: "question", posted_at: ymd(-4),
      expected_by: ymd(10), decided_at: null, decision_reason: null, appealed: false, votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, created_at: day(-1) },
    { id: "c0000000-0000-4000-8000-000000000003", filed_by: ME, target_kind: "result", target_id: "r3", target_label: "SAMPLE BAY GELDING · Sample fall classic · Open 1D",
      field: "time", current_value: "15.43", proposed_value: "15.348", reason: "Typo in the import: the time sheet says 15.348.", link: null,
      evidence: [ev("c3", "time-sheet-round-2.pdf", "pdf", 380_000)], status: "corrected", posted_at: ymd(-60), expected_by: ymd(-6), decided_at: day(-4),
      decision_reason: "The time sheet matches the claim, and the producer confirmed it. Was 15.43, now 15.348.", appealed: false, votes_agree: 3, votes_disagree: 0, votes_cant_tell: 0, created_at: day(-18) },
    { id: "c0000000-0000-4000-8000-000000000004", filed_by: ME, target_kind: "parentage", target_id: "p4", target_label: "SAMPLE GRAY MARE by SAMPLE FAME GUY",
      field: "dam", current_value: "SAMPLE DAM ONE", proposed_value: "SAMPLE DAM TWO", reason: "Her papers list a different dam.", link: null,
      evidence: [ev("c4", "papers-front.jpg", "photo", 1_800_000)], status: "upheld", posted_at: null, expected_by: ymd(-40), decided_at: day(-38),
      decision_reason: "The registry record matches the current dam. The photo shows a different horse's papers.", appealed: true, votes_agree: 0, votes_disagree: 3, votes_cant_tell: 1, created_at: day(-50) },
  ];
  const submissions = [
    { id: "s1", filed_by: ME, method: "csv", file_name: "winter-series-round2.csv", event_name: "Sample: Winter Series Round 2", rows_count: 42, pending_count: 11, official_count: 30,
      disputed_count: 1, trust_level: 4, official_on: ymd(9), upload_id: null, created_at: day(-5) },
    { id: "s2", filed_by: ME, method: "photo", file_name: "IMG_2231.HEIC", event_name: "Sample weekend jackpot", rows_count: 3, pending_count: 3, official_count: 0,
      disputed_count: 0, trust_level: 4, official_on: ymd(12), upload_id: null, created_at: day(-2) },
    { id: "s3", filed_by: ME, method: "typed", file_name: null, event_name: "Sample: spring open", rows_count: 1, pending_count: 1, official_count: 0,
      disputed_count: 0, trust_level: 5, official_on: ymd(13), upload_id: null, created_at: day(-1) },
  ];
  const queue = [
    { ...claims[0], id: "a0000000-0000-4000-8000-000000000001", filed_by: "x", target_label: "SAMPLE DASHING DUN · Sample: spring futurity · Open 1D", field: "money",
      current_value: "$1,250", proposed_value: "$2,150", reason: "Payout sheet shows $2,150 for 1st in the 1D. Looks like two digits were swapped.",
      evidence: [{ path: "x/evidence/a1/payout-sheet.pdf", name: "payout-sheet.pdf", kind: "pdf", size: 220_000 }], link: "https://example.test/sample-futurity-payouts",
      status: "in_review", votes_agree: 1, votes_disagree: 1, votes_cant_tell: 0, queue_reason: "appeal", my_vote: null, recused: false, recuse_reason: null, locked: false },
    { ...claims[0], id: "a0000000-0000-4000-8000-000000000002", filed_by: "system", target_label: "SAMPLE RED ROAN · Sample: county fair barrels · 3D", field: "time",
      current_value: "12.104", proposed_value: "Check against the time sheet", reason: "Data test: faster than any run on record for this pattern and arena. Often a typo.",
      evidence: [], link: null, status: "in_review", votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, queue_reason: "data_test", my_vote: null, recused: false, recuse_reason: null, locked: false },
    { ...claims[0], id: "a0000000-0000-4000-8000-000000000003", filed_by: "x", target_label: "SAMPLE STAR MARE · Sample: Winter Series barrel race · Open 4D", field: "rider",
      current_value: "Sample Rider F", proposed_value: "Sample Rider G", reason: "Catch ride that weekend.", evidence: [{ path: "x/evidence/a3/entry.jpg", name: "entry-form.jpg", kind: "photo", size: 900_000 }],
      status: "in_review", votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, queue_reason: "random", my_vote: null, recused: true,
      recuse_reason: "Your horse placed in the same class.", locked: false },
  ];
  const producerEvents = [
    { event_id: "e0000000-0000-4000-8000-000000000001", name: "Sample: Winter Series barrel race", starts_on: ymd(-9), ends_on: ymd(-8), city: "Sample town, TX", claim_status: "verified",
      results_count: 86, official_count: 40, pending_count: 44, disputed_count: 2, member_added_count: 12, published_at: day(-8) },
    { event_id: "e0000000-0000-4000-8000-000000000002", name: "Sample: New Year's open 4D", starts_on: ymd(16), ends_on: ymd(16), city: "Sample town, TX", claim_status: "pending",
      results_count: 0, official_count: 0, pending_count: 0, disputed_count: 0, member_added_count: 0, published_at: null },
  ];
  const disputes = [{ ...queue[0], id: "d0000000-0000-4000-8000-000000000001", target_label: "SAMPLE STAR MARE · Open 4D", field: "placing", current_value: "3rd", proposed_value: "T-2nd",
    reason: "Posted results show a tie for 2nd.", evidence: [{ path: "x/evidence/d1/posted.jpg", name: "posted-results.jpg", kind: "photo", size: 2_000_000 }], link: null,
    event_id: producerEvents[0].event_id, event_name: producerEvents[0].name, horse_name: "SAMPLE STAR MARE" }];
  return { claims, submissions, producerEvents, disputes, producers: [{ user_id: ME, name: "Sample Arena Promotions", status: "verified", created_at: day(-90), verified_at: day(-80) }] };
}
let db = seed();

// ---------------------------------------------------------------- the real tables
const NOTE = (c) => [c.target_label && `About: ${c.target_label}`, c.current_value && `Was: ${c.current_value}`, c.link && `Link: ${c.link}`, c.posted_at && `Posted: ${c.posted_at}`,
  c.evidence.length ? `Proof: ${c.evidence.map((e) => `${e.path}|${e.kind}|${e.size}`).join(" ; ")}` : null, c.reason && `Why: ${c.reason}`].filter(Boolean).join("\n");
const FIX_STATUS = { in_review: "open", question: "open", filed: "open", corrected: "done", upheld: "rejected" };
const STAMP = (d) => new Date(Date.parse(d)).toISOString();
const EVENT = (e) => ({ id: e.event_id, owner_id: ME, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, city: e.city, kind: "jackpot", status: "published", show_public: true, created_at: day(-30) });

export function seedR6() {
  if (mode === "empty") return { data_fixes: [], app_runs: [], producer_applications: [], result_uploads: [] };
  const fixes = db.claims.map((c) => ({ id: c.id, reporter: ME, target_kind: c.target_kind === "parentage" ? "animal" : c.target_kind, target_id: c.target_id,
    kind: c.target_kind === "parentage" ? "wrong_pedigree" : c.target_kind === "result" ? "wrong_result" : "fix", field: c.field, suggested_value: c.proposed_value, note: NOTE(c),
    status: FIX_STATUS[c.status] ?? "open", reviewed_at: c.decided_at, review_note: c.decision_reason, created_at: c.created_at }));
  // An open claim on the producer's own event (the producer dashboard counts it).
  const d = db.disputes[0];
  fixes.push({ id: d.id, reporter: "00000000-0000-4000-8000-000000000003", target_kind: "event", target_id: d.event_id, kind: "wrong_result", field: d.field, suggested_value: d.proposed_value,
    note: NOTE(d), status: "open", created_at: day(-2) });
  // Member-added results: one batch per submission (rows saved together share created_at).
  const runs = db.submissions.flatMap((sub) => Array.from({ length: Math.min(sub.rows_count, 5) }, (_, n) => ({ id: `${sub.id === "s1" ? "b1" : sub.id === "s2" ? "b2" : "b3"}000000-0000-4000-8000-00000000000${n}`,
    owner_id: ME, horse_name: ["SAMPLE STAR MARE", "SAMPLE RED ROAN", "MORNING MESA", "SAMPLE DASHING DUN", "SAMPLE NOBLE GROVE"][n], event_name: sub.event_name, run_on: sub.created_at.slice(0, 10),
    time_text: `15.${300 + n * 17}`, place: n + 1, source: sub.method === "csv" ? "sheet" : sub.method === "photo" ? "photo" : "typed", proof_path: sub.file_name ? `${ME}/sheets/${sub.id}/1-${sub.file_name}` : null,
    verification: n < sub.pending_count ? "unverified" : "verified", visibility: "private", created_at: STAMP(sub.created_at) })));
  const producers = mode === "new" ? [] : db.producers.map((x) => ({ id: "5a000000-0000-4000-8000-000000000001", user_id: ME, org_name: x.name, status: x.status === "verified" ? "approved" : x.status,
    created_at: x.created_at, reviewed_at: x.verified_at }));
  const events = db.producerEvents.map(EVENT);
  const results = db.producerEvents.flatMap((e) => Array.from({ length: Math.min(e.results_count, 12) }, (_, n) => ({ id: `${e.event_id.slice(0, 8)}-0000-4000-9000-${String(n).padStart(12, "0")}`,
    event_id: e.event_id, place: n + 1, horse_name: `SAMPLE HORSE ${n + 1}`, status: n < 5 ? "official" : n === 11 ? "disputed" : "pending", created_at: e.published_at ?? day(-1) })));
  const uploads = db.producerEvents.map((e, n) => ({ id: `5b000000-0000-4000-8000-00000000000${n}`, event_id: e.event_id, uploaded_by: ME, file_name: `results-${n + 1}.csv`, format: "csv",
    status: e.published_at ? "published" : "ready", published_at: e.published_at, created_at: day(-9) }));
  return { data_fixes: fixes, app_runs: runs, producer_applications: producers, events, results, result_uploads: uploads };
}

// The community tables this file fills, for mode=missing and mode=fail.
const OWN = new Set(["data_fixes", "app_runs", "producer_applications", "result_uploads"]);
export function r6Mode(m) {
  mode = ["normal", "empty", "missing", "fail", "new"].includes(m) ? m : "normal";
  db = seed();
  const s = seedR6();
  for (const [t, list] of Object.entries(s)) {
    if (OWN.has(t)) { setRows(t, list); continue; }
    const ids = new Set(list.map((r) => r.id));
    setRows(t, [...rows(t).filter((r) => !ids.has(r.id)), ...list]);
  }
  return { mode };
}

// { code, body } when mode=missing or mode=fail switches a community table or function off; undefined otherwise.
export function r6Gate(name) {
  if (!OWN.has(name) && !["publish_upload", "admin_review_fix"].includes(name)) return undefined;
  if (mode === "missing") return { code: 404, body: { code: OWN.has(name) ? "PGRST205" : "PGRST202", message: `Could not find the ${OWN.has(name) ? "table" : "function"} 'horsegpt.${name}' in the schema cache` } };
  if (mode === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
  return undefined;
}

export function rpcR6(name, body) {
  if (name === "publish_upload") {
    const u = rows("result_uploads").find((x) => x.id === body.p_upload);
    if (u) { u.published_at = new Date().toISOString(); u.status = "published"; }
    return rows("results").filter((r) => r.event_id === u?.event_id).length;
  }
  if (name === "admin_review_fix") {
    const f = rows("data_fixes").find((x) => x.id === body.p_fix);
    if (f) Object.assign(f, { status: body.p_status, review_note: body.p_note ?? null, reviewed_at: new Date().toISOString(), reviewed_by: ME });
    return null;
  }
  return undefined;
}
