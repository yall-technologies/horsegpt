// Wave 4 test stand-in: stallion directory and incentive programs.
//   registry(name, body): yalls-backend functions horsegpt_stallions, horsegpt_stallion_programs, horsegpt_stallion_in_foal,
//     horsegpt_incentive_programs, horsegpt_incentive_fees, horsegpt_incentive_eligibility, and horsegpt_sale_price_stats
//     for the stallions below (other sires fall through to the sales stand-in).
//   supabase(req, url, body): HorseGPT APP rpc stallion_directory and table program_enrollments.
// Modes (normal | empty | fail | missing):
//   app side:      GET  http://localhost:4011/__w4stallions?mode=fail   (&reset=1 clears saved nominations)
//   registry side: POST http://localhost:4010/rest/v1/rpc/__w4stallions  {"p_key":"test-lookup-key","mode":"fail"}
// Real program and horse names (public registry facts); no people. Links point at example.test (sample only).
import { randomUUID } from "node:crypto";

let regMode = "normal";
let appMode = "normal";
const enrollments = [];

const SRC = (slug) => `https://incentives.example.test/${slug}`;
const PROGRAMS = [
  { program_slug: "royal-crown", program: "Royal Crown", discipline: "barrel", stallion_count: 486, foal_count: 5210, payout_total: 18_420_000, first_year: "2009", last_year: "2026" },
  { program_slug: "future-fortunes", program: "Future Fortunes", discipline: "barrel", stallion_count: 402, foal_count: 4630, payout_total: 21_750_000, first_year: "2011", last_year: "2026" },
  { program_slug: "pink-buckle", program: "Pink Buckle", discipline: "barrel", stallion_count: 318, foal_count: 2980, payout_total: 9_860_000, first_year: "2013", last_year: "2026" },
  { program_slug: "select-stallion-stakes", program: "Select Stallion Stakes", discipline: "barrel", stallion_count: 154, foal_count: 1290, payout_total: 3_120_000, first_year: "2016", last_year: "2026" },
  { program_slug: "wpra-pesi", program: "WPRA Pro Elite Sire Incentive (PESI)", discipline: "barrel", stallion_count: 121, foal_count: 860, payout_total: 1_450_000, first_year: "2019", last_year: "2026" },
  { program_slug: "colorado-classic", program: "Colorado Classic", discipline: "barrel", stallion_count: 64, foal_count: 410, payout_total: 690_000, first_year: "2018", last_year: "2026" },
  { program_slug: "riata-buckle", program: "Riata Buckle", discipline: "roping", stallion_count: 88, foal_count: 940, payout_total: 2_310_000, first_year: "2017", last_year: "2026" },
].map((p) => ({ ...p, website: SRC(p.program_slug) }));

const NAMES = ["SAMPLE LONE CREEK", "SAMPLE HIGH DRIFTER", "SAMPLE NOBLE GROVE", "SAMPLE HIGH GROVE", "SAMPLE AMBER ARROW", "SAMPLE RUSTY DRIFTER", "SAMPLE LONE BLAZE",
  "SAMPLE RUSTY ECHO", "SAMPLE GOLDEN HOLLOW", "SAMPLE MISTY HOLLOW", "SAMPLE AMBER ECHO", "SAMPLE GOLDEN CREEK", "SAMPLE LONE ARROW", "SAMPLE RUSTY HOLLOW", "SAMPLE LONE FALCON",
  "SAMPLE MISTY FALCON", "SAMPLE JADE ECHO", "SAMPLE HIGH ECHO", "SAMPLE EMBER BLAZE", "SAMPLE OPAL FALCON", "SAMPLE GOLDEN ECHO", "SAMPLE EMBER HOLLOW", "SAMPLE JADE FALCON",
  "SAMPLE DUSTY BLAZE", "SAMPLE IRON GROVE", "SAMPLE SILVER HOLLOW", "SAMPLE AMBER DRIFTER", "SAMPLE MISTY ARROW"];
const pick = (i) => {
  const p = PROGRAMS.filter((_, j) => (i + j) % 3 !== 2 || j === 0).map((x) => x.program);
  return i % 5 === 4 ? p.filter((x) => x === "Riata Buckle" || x === "Royal Crown") : p.filter((x) => x !== "Riata Buckle" || i % 4 === 0);
};
const STALLIONS = NAMES.map((stallion, i) => {
  const programs = pick(i);
  const first = 2012 + (i % 8);
  const last = i % 6 === 5 ? 2024 : 2026;
  return { stallion, programs, years: `${first}-${last}`, latest_year: last, program_count: programs.length,
    discipline: programs.includes("Riata Buckle") ? (programs.length > 1 ? "both" : "roping") : "barrel" };
});
const byName = (n) => STALLIONS.find((s) => s.stallion === String(n ?? "").trim().toUpperCase());

const isoIn = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const us = (iso) => { const d = new Date(`${iso}T12:00:00Z`); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`; };
const word = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const Y = new Date().getUTCFullYear();

function fees(slug) {
  const p = PROGRAMS.find((x) => x.program_slug === slug || x.program.toLowerCase() === String(slug ?? "").toLowerCase());
  if (!p) return [];
  const src = `${p.website}/fees`;
  return [
    { year: String(Y), item: "Stallion enrollment", amount: "$1,500", due_date: isoIn(-75), detail: "Covers foals of the next crop.", source_url: src },
    { year: `${Y}-${String(Y + 1).slice(2)}`, item: "Foal nomination", amount: "1500", due_date: word(isoIn(47)), detail: "Foals of the current crop. Late fee applies after this date.", source_url: src },
    { year: String(Y + 1), item: "Late foal nomination", amount: "$2,500", due_date: us(isoIn(167)), detail: null, source_url: src },
    { year: String(Y + 1), item: "Stallion re-enrollment", amount: "$1,000 - $1,500", due_date: isoIn(105), detail: "Depends on how many foals are nominated.", source_url: src },
    { year: String(Y), item: "Yearling payment", amount: "$350", due_date: us(isoIn(-12)), detail: null, source_url: src },
    { year: String(Y + 1), item: "Futurity entry", amount: "TBA", due_date: "TBA", detail: "Set each spring.", source_url: src },
  ];
}

function programsFor(name) {
  const s = byName(name);
  if (!s) return [];
  const [from, to] = s.years.split("-").map(Number);
  const out = [];
  for (let y = to; y >= Math.max(from, to - 4); y--) {
    for (const prog of s.programs) {
      const p = PROGRAMS.find((x) => x.program === prog);
      out.push({ program: prog, year: String(y), status: y === to ? "Enrolled" : "Enrolled (past)", discipline: p.discipline, source_url: `${p.website}/stallions/${y}` });
    }
  }
  return out;
}

const MARES = ["SAMPLE KEEN FALCON", "SAMPLE MISTY DRIFTER", "SAMPLE NOBLE BLAZE", "SAMPLE IRON CREEK", "SAMPLE MISTY GROVE", "SAMPLE FROSTY BLAZE", "SAMPLE IRON ECHO"];
const SALES = [["Fall Mixed Sale", "Oklahoma City, OK"], ["Winter Select Sale", "Fort Worth, TX"], ["Online Broodmare Sale", "Online"]];
function inFoal(name) {
  const s = byName(name);
  if (!s) return [];
  const n = (s.stallion.length % 4) + 2;
  return Array.from({ length: n }, (_, i) => {
    const [sale] = SALES[i % 3];
    const date = isoIn(-40 - i * 70);
    return { mare: MARES[(i + s.stallion.length) % MARES.length], sale_name: `${sale} ${date.slice(0, 4)}`, sale_date: date, hip: String(100 + i * 17),
      last_service_date: isoIn(-40 - i * 70 - 90), source_url: `https://sales.example.test/results/${date}/${100 + i * 17}` };
  });
}

function priceStats(name) {
  const s = byName(name);
  if (!s) return undefined;
  const base = 9000 + (s.stallion.length * 1300) % 14000;
  return [Y - 4, Y - 3, Y - 2, Y - 1, Y].map((year, i) => {
    const median = Math.round((base + i * 1800 + ((i * 7) % 3) * 900) / 100) * 100;
    return { year, sold: 3 + ((i + s.stallion.length) % 6), rno: i % 3, median_price: median, avg_price: median + 1400, top_price: median * 3 + 5000, currency: "USD" };
  });
}

const MY_HORSE_SIRE = { PEPPER: "SAMPLE LONE CREEK", RIO: "SAMPLE HIGH DRIFTER", LACEY: "SAMPLE LONE BLAZE" };
function eligibility(body) {
  const sireName = String(body.p_sire ?? "").trim().toUpperCase() || MY_HORSE_SIRE[String(body.p_horse ?? "").trim().toUpperCase()] || "";
  const s = byName(sireName);
  const foal = Number(body.p_foal_year) || null;
  const horse = String(body.p_horse ?? "").trim().toUpperCase();
  return PROGRAMS.map((p, i) => {
    const enrolled = Boolean(s && s.programs.includes(p.program));
    const years = enrolled ? [String((foal ?? Y) - 2), String((foal ?? Y) - 1), String(foal ?? Y)] : [];
    const nominated = enrolled && i === 0 && horse.length > 0;
    return {
      program: p.program, discipline: p.discipline, sire_enrolled: enrolled, sire_years: years, foal_nominated: nominated,
      nomination_year: nominated ? String(foal ?? Y) : null, payouts_count: nominated ? 2 : 0, payouts_total: nominated ? 3850 : 0,
      verdict: nominated ? "eligible" : enrolled ? "sire_enrolled" : "not_enrolled",
      note: enrolled ? null : "Sire not on this program's enrolled list for these years.", source_url: `${p.website}/stallions`,
    };
  });
}

function stallionList(body) {
  const q = String(body.p_q ?? "").trim().toUpperCase();
  const prog = String(body.p_program ?? "").trim().toLowerCase();
  const year = Number(body.p_year) || null;
  const limit = Math.min(Number(body.p_limit) || 24, 50);
  const offset = Math.max(Number(body.p_offset) || 0, 0);
  const hit = STALLIONS.filter((s) => (!q || s.stallion.includes(q))
    && (!prog || s.programs.some((p) => p.toLowerCase() === prog || PROGRAMS.find((x) => x.program === p)?.program_slug === prog))
    && (!year || (() => { const [a, b] = s.years.split("-").map(Number); return year >= a && year <= b; })()));
  return hit.slice(offset, offset + limit).map((s) => ({ ...s, total_count: hit.length }));
}

export function registry(name, body) {
  if (name === "__w4stallions") { regMode = body.mode ?? "normal"; return { code: 200, body: { mode: regMode } }; }
  const mine = ["horsegpt_stallions", "horsegpt_stallion_programs", "horsegpt_stallion_in_foal", "horsegpt_incentive_programs", "horsegpt_incentive_fees", "horsegpt_incentive_eligibility"];
  const stats = name === "horsegpt_sale_price_stats" && byName(body.p_sire);
  if (name === "horsegpt_stallion_programs" && !byName(body.p_stallion)) return undefined; // the sales stand-in answers its own sires
  if (name === "horsegpt_sale_price_stats" && !stats) return undefined;
  if (!mine.includes(name) && !stats) return undefined;
  if (regMode === "fail") return { code: 500, body: { message: "sample failure" } };
  if (regMode === "missing") return { code: 404, body: { code: "PGRST202", message: `Could not find the function ${name}` } };
  if (regMode === "empty") return { code: 200, body: [] };
  switch (name) {
    case "horsegpt_stallions": return { code: 200, body: stallionList(body) };
    case "horsegpt_stallion_programs": return { code: 200, body: programsFor(body.p_stallion) };
    case "horsegpt_stallion_in_foal": return { code: 200, body: inFoal(body.p_stallion) };
    case "horsegpt_incentive_programs": return { code: 200, body: PROGRAMS };
    case "horsegpt_incentive_fees": return { code: 200, body: fees(body.p_program) };
    case "horsegpt_incentive_eligibility": return { code: 200, body: eligibility(body) };
    case "horsegpt_sale_price_stats": return { code: 200, body: priceStats(body.p_sire) };
  }
  return undefined;
}

// Members' own stallions standing at stud (sample farms, no people).
const MEMBER_STALLIONS = [
  { animal_id: "22222222-2222-4222-8222-000000000001", name: "SAMPLE HIGH GROVE", breed: "Quarter Horse", color: "Bay", foal_year: 2005, fee_cents: 250000, fee_year: Y + 1,
    methods: ["fresh_cooled", "frozen"], incentives: ["Royal Crown", "Future Fortunes"], station_name: "Sample Ranch", state: "TX", standing_profile_slug: "sample-ranch", registry_ref: "39616" },
  { animal_id: "22222222-2222-4222-8222-000000000002", name: "Sample Dun It Again", breed: "Quarter Horse", color: "Dun", foal_year: 2017, fee_cents: 120000, fee_year: Y + 1,
    methods: ["live_cover", "ai_on_farm", "fresh_cooled"], incentives: ["Pink Buckle"], station_name: "Sample Creek Stallion Station", state: "OK", standing_profile_slug: "sample-creek", registry_ref: null },
  { animal_id: "22222222-2222-4222-8222-000000000003", name: "SAMPLE MISTY ARROW", breed: "Quarter Horse", color: "Blue roan", foal_year: 2012, fee_cents: null, fee_year: null,
    methods: ["frozen"], incentives: [], station_name: "Sample High Plains Equine", state: "CO", standing_profile_slug: null, registry_ref: null },
];

const send = (code, body) => ({ code, body });
export function supabase(req, url, body) {
  if (url.pathname === "/__w4stallions") {
    appMode = url.searchParams.get("mode") ?? "normal";
    if (url.searchParams.get("reset") === "1") enrollments.length = 0;
    return send(200, { mode: appMode });
  }
  if (url.pathname === "/rest/v1/rpc/stallion_directory") {
    if (appMode === "fail") return send(500, { code: "XX000", message: "sample failure" });
    if (appMode === "missing") return send(404, { code: "PGRST202", message: "Could not find the function horsegpt.stallion_directory" });
    if (appMode === "empty") return send(200, []);
    const q = String(body.p_q ?? "").trim().toUpperCase();
    const m = String(body.p_method ?? "").trim();
    const st = String(body.p_state ?? "").trim().toUpperCase();
    return send(200, MEMBER_STALLIONS.filter((s) => (!q || s.name.toUpperCase().includes(q)) && (!m || s.methods.includes(m)) && (!st || s.state === st)));
  }
  if (url.pathname === "/rest/v1/program_enrollments") {
    if (appMode === "fail") return send(500, { code: "XX000", message: "sample failure" });
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (req.method === "GET") {
      const a = url.searchParams.get("animal_id")?.replace(/^eq\./, "");
      const rows = enrollments.filter((e) => !a || e.animal_id === a).sort((x, y) => y.created_at.localeCompare(x.created_at));
      return send(200, single ? rows[0] ?? null : rows);
    }
    if (req.method === "POST") {
      const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), paid_status: "unpaid", ...r }));
      enrollments.push(...added);
      return send(201, single ? added[0] : added);
    }
  }
  return undefined;
}
