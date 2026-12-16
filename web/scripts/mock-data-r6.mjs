// Dev-only sample data for the community records screens (claims, audit queue, producer dashboard,
// added results, sire pages), used by mock-supabase.mjs. Made-up horses, events and people only.
//   GET /__r6?mode=normal|empty|missing|fail|new   switches what the tables return (new = a brand-new member)
const ME = "00000000-0000-4000-8000-000000000001";
const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString();
const ymd = (d) => day(d).slice(0, 10);
let mode = "normal";

const ev = (path, name, kind, size) => ({ path: `${ME}/evidence/${path}/${name}`, name, kind, size });

function seed() {
  const claims = [
    { id: "c0000000-0000-4000-8000-000000000001", filed_by: ME, target_kind: "result", target_id: "r1", target_label: "BRAZILLIONAIRE · Sample: Winter Series barrel race · Open 4D",
      field: "placing", current_value: "3rd", proposed_value: "T-2nd", reason: "The posted results show a tie for 2nd with the 15.301. The secretary's sheet is attached.",
      link: "https://example.test/sample-winter-series-results", evidence: [ev("c1", "winter-series-posted-results.jpg", "photo", 2_140_000)], status: "in_review", posted_at: ymd(-9),
      expected_by: ymd(5), decided_at: null, decision_reason: null, appealed: false, votes_agree: 2, votes_disagree: 0, votes_cant_tell: 1, created_at: day(-3) },
    { id: "c0000000-0000-4000-8000-000000000002", filed_by: ME, target_kind: "result", target_id: "r2", target_label: "HEAVENS SAKES · Sample weekend jackpot · 2D",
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
  const claimEvents = [
    { claim_id: claims[0].id, at: day(-3), kind: "filed", note: "With 1 photo and a link", by_label: "You" },
    { claim_id: claims[0].id, at: day(-2.5), kind: "in_review", note: "Owner, rider and producer told", by_label: null },
    { claim_id: claims[0].id, at: day(-2), kind: "vote", note: "Agree", by_label: "A reviewer" },
    { claim_id: claims[0].id, at: day(-1), kind: "producer_reply", note: "Our sheet had the tie. We'll fix it on our side too.", by_label: "The producer" },
    { claim_id: claims[0].id, at: day(-0.5), kind: "vote", note: "Agree", by_label: "A reviewer" },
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
  const sires = [
    { sire_key: "sample-fame-guy", sire_name: "SAMPLE FAME GUY", reg_no: "0000001", foal_year: 2008, offspring_count: 7, earners: 6, total_money: 61_660, last_pulled_at: day(-1),
      coverage_note: "Covers published results from 25 results sites and member uploads matched to this sire. Equi-Stat, QData and Equibase reports are not copied." },
    { sire_key: "sample-dash-of-sample", sire_name: "SAMPLE DASH OF SAMPLE", reg_no: "0000002", foal_year: 2011, offspring_count: 31, earners: 22, total_money: 148_210, last_pulled_at: day(-1), coverage_note: null },
    { sire_key: "sample-streakin-six", sire_name: "SAMPLE STREAKIN SIX", reg_no: null, foal_year: 2006, offspring_count: 12, earners: 9, total_money: 40_050, last_pulled_at: day(-1), coverage_note: null },
  ];
  const off = [
    ["SAMPLE FAMOUS FLING", 2017, "SAMPLE DAM ONE", 1], ["SAMPLE FAME AND FIRE", 2018, "SAMPLE DAM TWO", 2], ["SAMPLE GUYS GOLD", 2016, "SAMPLE DAM THREE", 3],
    ["SAMPLE FRENCH FAME", 2019, "SAMPLE DAM FOUR", 4], ["SAMPLE FAMOUS DUN", 2020, "SAMPLE DAM FIVE", 3], ["SAMPLE GUY TOO", 2015, "SAMPLE DAM SIX", 1],
    ["SAMPLE FAMED", 2021, "SAMPLE DAM SEVEN", 4], ["SAMPLE NO PAPERS", 2019, "SAMPLE DAM EIGHT", 5],
  ];
  const SOURCES = [["Published results (sample)", 3, false], ["Member photo of posted results", 4, true], ["Producer verified sheet", 2, false], ["Association record", 1, false]];
  const DISC = ["Barrels", "Barrels", "Barrels", "Poles", "Breakaway"];
  const sireRows = [];
  off.forEach(([horse, foal, dam, pt], i) => {
    for (let k = 0; k < 6; k++) {
      const [src, trust, member] = SOURCES[(i + k) % SOURCES.length];
      const year = 2023 + ((i + k) % 4);
      const place = (i + k) % 5 === 4 ? null : ((i * 3 + k) % 6) + 1;
      sireRows.push({ sire_key: "sample-fame-guy", horse_name: horse, record_id: null, foal_year: foal, dam_name: dam, parentage_trust: pt,
        event_name: `Sample event ${k + 1}`, event_date: `${year}-0${(k % 9) + 1}-1${k % 9}`, discipline: DISC[(i + k) % DISC.length], division: `${(k % 4) + 1}D`,
        place, money: place ? Math.round((2600 - place * 380 + i * 90) / 10) * 10 : null, trust_level: i === 3 && k === 0 ? 5 : trust,
        status: i === 4 && k === 1 ? "disputed" : k === 5 ? "pending" : "official", source_label: src, from_member: member });
    }
  });
  return { claims, claimEvents, submissions, queue, producerEvents, disputes, sires, sireRows, votes: [], producers: [{ user_id: ME, name: "Sample Arena Promotions", status: "verified", created_at: day(-90), verified_at: day(-80) }], eventClaims: [] };
}
let db = seed();

const rep = () => (mode === "new"
  ? { user_id: ME, rights_level: "new", accepted_count: 4, rejected_count: 0, agreement_rate: null, open_claims: 1, votes_today: 0, account_days: 9, suspended_until: null }
  : { user_id: ME, rights_level: "trusted", accepted_count: 63, rejected_count: 2, agreement_rate: 0.91, open_claims: 2, votes_today: 4, account_days: 210, suspended_until: null });

const TABLES = {
  record_claims: () => db.claims, record_claim_events: () => db.claimEvents, record_submissions: () => db.submissions, record_reputation: () => [rep()],
  record_producers: () => (mode === "new" ? [] : db.producers), event_claims: () => db.eventClaims, record_votes: () => db.votes,
  sire_stats_v: () => db.sires, sire_offspring_results_v: () => db.sireRows,
};
const RPCS = new Set(["records_file_claim", "records_withdraw_claim", "records_appeal_claim", "records_audit_queue", "records_decide_claim", "records_add_results",
  "records_producer_events", "records_producer_disputes", "records_publish_event", "records_producer_respond"]);

export function r6Mode(m) {
  mode = ["normal", "empty", "missing", "fail", "new"].includes(m) ? m : "normal";
  db = seed();
  return { mode };
}

const unq = (v) => v.replace(/^"|"$/g, "");
function keep(row, key, expr) {
  if (["select", "order", "limit", "offset"].includes(key)) return true;
  const [op, ...rest] = expr.split(".");
  const arg = rest.join(".");
  if (op === "eq") return String(row[key]) === unq(arg);
  if (op === "ilike") return String(row[key] ?? "").toLowerCase().includes(unq(arg).replace(/%/g, "").toLowerCase());
  if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(row[key]));
  return true;
}

// Returns { code, body } for community tables, or undefined for anything else.
export function restR6(table, url, method, body) {
  if (!(table in TABLES)) return undefined;
  if (mode === "missing") return { code: 404, body: { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` } };
  if (mode === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
  if (method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ created_at: new Date().toISOString(), ...r }));
    if (table === "record_votes") db.votes.push(...list);
    if (table === "record_producers") db.producers.push(...list.map((r) => ({ user_id: ME, ...r })));
    if (table === "event_claims") db.eventClaims.push(...list.map((r) => ({ claimed_by: ME, ...r })));
    return { code: 201, body: list };
  }
  let rows = mode === "empty" && table !== "record_reputation" ? [] : TABLES[table]();
  rows = rows.filter((r) => [...url.searchParams.entries()].every(([k, v]) => keep(r, k, v)));
  const order = url.searchParams.get("order");
  if (order) {
    const [col, dir] = order.split(".");
    rows = [...rows].sort((a, b) => (typeof a[col] === "number" ? a[col] - b[col] : String(a[col] ?? "").localeCompare(String(b[col] ?? ""))) * (dir === "desc" ? -1 : 1));
  }
  const limit = Number(url.searchParams.get("limit") ?? 0);
  return { code: 200, body: limit ? rows.slice(0, limit) : rows };
}

export function rpcR6(name, body) {
  if (!RPCS.has(name)) return undefined;
  if (mode === "missing") return { code: 404, body: { code: "PGRST202", message: `Could not find the function horsegpt.${name}` } };
  if (mode === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
  const empty = mode === "empty";
  switch (name) {
    case "records_audit_queue": return { code: 200, body: empty ? [] : db.queue };
    case "records_producer_events": return { code: 200, body: empty ? [] : db.producerEvents };
    case "records_producer_disputes": return { code: 200, body: empty ? [] : db.disputes };
    case "records_file_claim": {
      const p = body.p ?? {};
      const status = p.evidence?.length || p.link ? "filed" : "question";
      db.claims.unshift({ ...p, filed_by: ME, status, expected_by: ymd(14), decided_at: null, decision_reason: null, appealed: false, votes_agree: 0, votes_disagree: 0, votes_cant_tell: 0, created_at: day(0) });
      return { code: 200, body: { id: p.id, status, expected_by: ymd(14) } };
    }
    case "records_add_results": {
      const rows = body.p_rows ?? [];
      db.submissions.unshift({ id: `s${Date.now()}`, filed_by: ME, method: body.p_method, file_name: body.p_file?.name ?? null, event_name: body.p_event?.name ?? null,
        rows_count: rows.length, pending_count: rows.length, official_count: 0, disputed_count: 0, trust_level: body.p_file ? 4 : 5, official_on: ymd(14), upload_id: null, created_at: day(0) });
      return { code: 200, body: { submission_id: "s-new", added: rows.length, pending: rows.length, duplicates: 0 } };
    }
    case "records_publish_event": return { code: 200, body: 44 };
    default: return { code: 200, body: null };
  }
}
