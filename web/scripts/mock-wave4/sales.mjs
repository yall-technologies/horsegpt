// Wave 4 test stand-in: sale results, catalogs, price stats, name check (yalls-backend functions) and
// sale notes + online auctions (HorseGPT APP tables/rpcs). Sample data only: real horse and sale names,
// no buyer, consignor or any person's name. Prices are realistic for each sale.
//
// Control: app side (mock Supabase, :4011)  GET /__w4sales?mode=normal|empty|fail|missing  (also reseeds; ?reset=1 only reseeds)
//          registry side (:4010, used by CI)  POST /rest/v1/rpc/__w4sales {"p_key":"test-lookup-key","mode":"fail"}
// The mode is shared by both stand-ins through a small file in the temp folder, so both answer the same way.
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Listings belong to the market stand-in when it is there: lot titles are read from it (same module instance).
const market = await import("./market.mjs").catch(() => null);
function listingTitle(id) {
  const own = t.listings.find((x) => x.id === id);
  if (own) return own.title;
  try {
    const r = market?.supabase?.({ method: "GET", headers: {} }, new URL(`http://mock/rest/v1/listings?id=eq.${id}&select=title`), {});
    const row = Array.isArray(r?.body) ? r.body[0] : r?.body;
    return row?.title ?? "Listed horse";
  } catch { return "Listed horse"; }
}
const MODE_FILE = join(tmpdir(), "w4-sales-mode.txt");
const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-0000000000a2";
const mode = () => { try { return readFileSync(MODE_FILE, "utf8").trim() || "normal"; } catch { return "normal"; } };
const setMode = (m) => { try { writeFileSync(MODE_FILE, m); } catch { /* read-only tmp: stay normal */ } };

// ---------------- Sale results (registry side) ----------------

const SALES = {
  hpFall26: { sale_name: "Heritage Place Fall Sale 2026", sale_date: "2026-10-16", sale_location: "Oklahoma City, OK", source_platform: "heritageplace", currency: "USD", slug: "fall-sale-2026" },
  hpWinter26: { sale_name: "Heritage Place Winter Sale 2026", sale_date: "2026-01-09", sale_location: "Oklahoma City, OK", source_platform: "heritageplace", currency: "USD", slug: "winter-sale-2026" },
  hpFall25: { sale_name: "Heritage Place Fall Sale 2025", sale_date: "2025-10-17", sale_location: "Oklahoma City, OK", source_platform: "heritageplace", currency: "USD", slug: "fall-sale-2025" },
  hpFall17: { sale_name: "Heritage Place Fall Sale 2017", sale_date: "2017-10-20", sale_location: "Oklahoma City, OK", source_platform: "heritageplace", currency: "USD", slug: "fall-sale-2017" },
  pink26: { sale_name: "Pink Buckle Elite Sale 2026", sale_date: "2026-05-15", sale_location: "Guthrie, OK", source_platform: "pinkbuckle", currency: "USD", slug: "elite-sale-2026" },
  wb26: { sale_name: "Western Bloodstock Online Select Sale 2026", sale_date: "2026-09-12", sale_location: "Online", source_platform: "westernbloodstock", currency: "USD", slug: "online-select-2026" },
  arq26: { sale_name: "Arqana August Yearling Sale 2026", sale_date: "2026-08-15", sale_location: "Deauville, France", source_platform: "arqana", currency: "EUR", slug: "august-yearling-2026" },
  kee26: { sale_name: "Keeneland September Yearling Sale 2026", sale_date: "2026-09-14", sale_location: "Lexington, KY", source_platform: "keeneland", currency: "USD", slug: "september-2026" },
  fasig26: { sale_name: "Fasig-Tipton Saratoga Select Yearling Sale 2026", sale_date: "2026-08-10", sale_location: "Saratoga Springs, NY", source_platform: "fasigtipton", currency: "USD", slug: "saratoga-2026" },
};
const SITE = { heritageplace: "https://www.heritageplace.com", pinkbuckle: "https://www.pinkbuckle.com", westernbloodstock: "https://www.westernbloodstock.com",
  arqana: "https://www.arqana.com", keeneland: "https://www.keeneland.com", fasigtipton: "https://www.fasigtipton.com" };

// [sale, hip, horse, sire, dam, sex, foal year, price, status, in foal to]
const RAW = [
  ["hpFall26", "112", "FAMOUS JETS LADY", "FAMOUS LIL JET", "SIX MOVES BABE", "F", 2025, 34000, "Sold"],
  ["hpFall26", "118", "JETTIN TO FAME", "FAMOUS LIL JET", "DASHING FIRST LADY", "C", 2025, 27500, "Sold"],
  ["hpFall26", "131", "LIL JET SET GO", "FAMOUS LIL JET", "FRENCH STREAKIN", "F", 2025, 18000, "RNA"],
  ["hpFall26", "144", "FRENCHMANS SIX", "FRENCHMANS GUY", "SIX MOVES LADY", "G", 2025, 22500, "Sold"],
  ["hpFall26", "152", "GUYS FAMOUS DREAM", "FRENCHMANS GUY", "FAMOUS DREAM GIRL", "F", 2025, 41000, "Sold"],
  ["hpFall26", "167", "SHAWNE BAY STREAK", "SHAWNE BAY", "THUNDERS FIRST LADY", "C", 2025, 12500, "Sold"],
  ["hpFall26", "171", "BAY THUNDER JET", "SHAWNE BAY", "JETS LAST DANCE", "F", 2025, 9500, "Sold"],
  ["hpFall26", "188", "STREAKIN SIXES", "SIX MOVES", "STREAKIN DIVA", "F", 2025, 16000, "Sold"],
  ["hpFall26", "203", "DASH TA THE CASH", "DASH TO GLORY", "BLUES CASH GIRL", "C", 2025, null, "Out"],
  ["hpFall26", "215", "SILVERADO SUNRISES GIRL", "SILVERADO SUNRISE", "FAMES FIRST LADY", "F", 2025, 52000, "Sold"],
  ["hpFall26", "226", "EPIC FIRST DOWN", "EPIC LEADER", "FIRST DOWN DAISY", "C", 2025, 14500, "Sold"],
  ["hpFall26", "239", "SLICK SIX DESIGN", "SLICK BY DESIGN", "SIX MOVES BABE", "F", 2025, 19500, "Sold"],
  ["hpFall26", "244", "FLITTIN TO FAME", "FIRE WATER FLIT", "FAMOUS LADY JET", "F", 2025, 8000, "RNA"],
  ["hpFall26", "251", "FAMOUS BAY ROSE", "FAMOUS BAY", "ROSE OF THE STREAK", "F", 2025, 11000, "Sold"],
  ["hpFall26", "263", "JL STREAKIN SIX", "JL SIRIUSLY STREAKIN", "SIX MOVES LADY", "G", 2025, 13500, "Sold"],
  ["hpFall26", "270", "BOLD BAY FAME", "FAMOUS BAY", "BOLD DASH BABE", "C", 2025, 7500, "Sold"],
  ["hpWinter26", "18", "SIX MOVES N JETS", "SIX MOVES", "FAMOUS JET LADY", "M", 2019, 28500, "Sold", "FAMOUS LIL JET"],
  ["hpWinter26", "24", "DASHIN FRENCH GIRL", "FRENCHMANS GUY", "DASHIN BLUE DIVA", "M", 2017, 21000, "Sold", "SILVERADO SUNRISE"],
  ["hpWinter26", "37", "JETS BAY LADY", "SHAWNE BAY", "JET LADY DASH", "M", 2016, 6500, "RNA", "SHAWNE BAY"],
  ["hpWinter26", "45", "FAMOUS FIRST ROSE", "FAMOUS LIL JET", "ROSE OF THE STREAK", "F", 2025, 15500, "Sold"],
  ["hpWinter26", "52", "BAY BOLD THUNDER", "SHAWNE BAY", "BOLD THUNDER GIRL", "G", 2024, 10500, "Sold"],
  ["hpFall25", "104", "FAMOUS LIL ROSE", "FAMOUS LIL JET", "ROSE OF THE STREAK", "F", 2024, 31000, "Sold"],
  ["hpFall25", "119", "JETTA FRENCH FAME", "FAMOUS LIL JET", "FRENCH FAME DIVA", "C", 2024, 23500, "Sold"],
  ["hpFall25", "126", "LIL JET STREAKER", "FAMOUS LIL JET", "STREAKIN DIVA", "G", 2024, 19000, "Sold"],
  ["hpFall25", "138", "GUYS SIX LADY", "FRENCHMANS GUY", "SIX MOVES LADY", "F", 2024, 36500, "Sold"],
  ["hpFall25", "149", "SHAWNE THUNDER BAY", "SHAWNE BAY", "THUNDERS FIRST LADY", "F", 2024, 14000, "Sold"],
  ["hpFall25", "157", "FIRST BAY STREAK", "SHAWNE BAY", "FIRST DOWN DAISY", "C", 2024, 8500, "Sold"],
  ["hpFall25", "164", "BAY DASH THUNDER", "SHAWNE BAY", "DASHING FIRST LADY", "G", 2024, 6000, "RNA"],
  ["hpFall25", "172", "FAMOUS BAY DREAM", "FAMOUS BAY", "FAMOUS DREAM GIRL", "F", 2024, 12000, "Sold"],
  ["hpFall25", "181", "FAMOUS BAY CASH", "FAMOUS BAY", "BLUES CASH GIRL", "C", 2024, 9000, "Sold"],
  ["hpFall25", "195", "SILVERADO SUNRISE BLUE", "SILVERADO SUNRISE", "DASHIN BLUE DIVA", "C", 2024, 47500, "Sold"],
  ["hpFall25", "208", "SIX MOVES FAME", "SIX MOVES", "FAMES FIRST LADY", "F", 2024, 17500, "Sold"],
  ["hpFall25", "214", "DASH TA RICHES", "DASH TO GLORY", "RICH LADY JET", "F", 2024, 25000, "Sold"],
  ["hpFall17", "141", "GUNS R FOR THUNDER", "SHAWNE BAY", "THUNDERS FIRST LADY", "C", 2016, 18500, "Sold"],
  ["pink26", "7", "PINK JET SET", "FAMOUS LIL JET", "PINK STREAK LADY", "F", 2025, 38000, "Sold"],
  ["pink26", "12", "FRENCH PINK GUY", "FRENCHMANS GUY", "PINK DASH DIVA", "G", 2025, 29500, "Sold"],
  ["pink26", "21", "BAY PINK THUNDER", "SHAWNE BAY", "PINK THUNDER GIRL", "F", 2025, 11500, "Sold"],
  ["pink26", "30", "SLICK PINK DESIGN", "SLICK BY DESIGN", "PINK DASH DIVA", "F", 2025, 9000, "RNA"],
  ["wb26", "3", "WESTERN JET FAME", "FAMOUS LIL JET", "WESTERN STAR LADY", "F", 2025, 26000, "Sold"],
  ["wb26", "9", "STREAKIN BAY WEST", "SHAWNE BAY", "STREAKIN DIVA", "G", 2023, 13000, "Sold"],
  ["wb26", "15", "EPIC WESTERN SIX", "EPIC LEADER", "SIX MOVES LADY", "C", 2025, null, "Out"],
  ["arq26", "64", "SAMPLE FILLE DE KINGMAN", "KINGMAN", "LADY OF DEAUVILLE", "F", 2025, 85000, "Sold"],
  ["arq26", "77", "SAMPLE FILS DE SIYOUNI", "SIYOUNI", "BELLE NORMANDE", "C", 2025, 140000, "Sold"],
  ["arq26", "91", "SAMPLE WOOTTON COLT", "WOOTTON BASSETT", "REINE DES PRES", "C", 2025, 62000, "RNA"],
  ["kee26", "412", "SAMPLE SAMPLE SIRE BOLD COLT", "SAMPLE SIRE BOLD", "CAROLINA STAR", "C", 2025, 450000, "Sold"],
  ["kee26", "588", "SAMPLE CURLIN FILLY", "CURLIN", "BLUEGRASS BELLE", "F", 2025, 210000, "Sold"],
  ["fasig26", "103", "SAMPLE GUN RUNNER COLT", "GUN RUNNER", "SARATOGA SONG", "C", 2025, 600000, "Sold"],
];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const RESULTS = RAW.map(([sale, hip, horse, sire, dam, sex, foal, price, status, inFoal], i) => {
  const s = SALES[sale];
  return { id: `sr-${String(i + 1).padStart(4, "0")}`, hip, horse, sire, dam, sex, foal_date: String(foal), price, currency: s.currency, sale_name: s.sale_name,
    sale_date: s.sale_date, sale_location: s.sale_location, result_status: status, in_foal_to: inFoal ?? null, source_platform: s.source_platform,
    source_url: `${SITE[s.source_platform]}/sales/${s.slug}/hip-${hip}-${slug(horse)}` };
});

const has = (v, q) => !q || String(v ?? "").toUpperCase().includes(String(q).toUpperCase().trim());
const med = (a) => { const v = [...a].sort((x, y) => x - y); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const soldOf = (rows) => rows.filter((r) => r.result_status === "Sold" && r.price);

function saleResults(b) {
  let rows = RESULTS.filter((r) => has(r.horse, b.p_q) && has(r.sire, b.p_sire) && has(r.sale_name, b.p_sale)
    && (!b.p_year || r.sale_date.startsWith(String(b.p_year))) && (!b.p_platform || r.source_platform === b.p_platform));
  rows = [...rows].sort(b.p_sort === "price" ? (x, y) => (y.price ?? -1) - (x.price ?? -1) : (x, y) => y.sale_date.localeCompare(x.sale_date) || Number(x.hip) - Number(y.hip));
  const total = rows.length;
  const off = Math.max(0, Number(b.p_offset ?? 0));
  const lim = Math.min(50, Number(b.p_limit ?? 25));
  return rows.slice(off, off + lim).map((r) => ({ ...r, total_count: total }));
}

function catalogs(b) {
  return Object.values(SALES).filter((s) => has(s.sale_name, b.p_q) && (!b.p_year || s.sale_date.startsWith(String(b.p_year))))
    .sort((x, y) => y.sale_date.localeCompare(x.sale_date)).slice(0, Math.min(50, Number(b.p_limit ?? 50)))
    .map((s) => {
      const lots = RESULTS.filter((r) => r.sale_name === s.sale_name);
      const sold = soldOf(lots);
      // Lots counts are the whole catalog (the sample rows above are a slice of it).
      const scale = s.source_platform === "heritageplace" ? 22 : s.source_platform === "keeneland" ? 180 : 6;
      return { sale_name: s.sale_name, sale_date: s.sale_date, sale_location: s.sale_location, source_platform: s.source_platform,
        lots: lots.length * scale, sold: sold.length * scale, rno: (lots.length - sold.length) * scale,
        median_price: med(sold.map((r) => r.price)), top_price: sold.length ? Math.max(...sold.map((r) => r.price)) : null, currency: s.currency };
    });
}

function priceStats(b) {
  const rows = RESULTS.filter((r) => has(r.sire, b.p_sire) && b.p_sire);
  const by = new Map();
  for (const r of rows) { const y = Number(r.sale_date.slice(0, 4)); by.set(y, [...(by.get(y) ?? []), r]); }
  return [...by.entries()].sort((a, b2) => b2[0] - a[0]).map(([year, list]) => {
    const sold = soldOf(list).map((r) => r.price);
    return { year, sold: sold.length, rno: list.length - sold.length, median_price: med(sold), avg_price: sold.length ? Math.round(sold.reduce((s, x) => s + x, 0) / sold.length) : null,
      top_price: sold.length ? Math.max(...sold) : null, currency: list[0].currency };
  });
}

const REGISTERED = [
  ...new Set([...RESULTS.map((r) => r.horse), ...RESULTS.map((r) => r.sire), ...RESULTS.map((r) => r.dam)]),
].map((name, i) => {
  const own = RESULTS.find((r) => r.horse === name);
  const breed = /SAMPLE|KINGMAN|SIYOUNI|WOOTTON|MISCHIEF|CURLIN|GUN RUNNER/.test(name) || RESULTS.some((r) => r.dam === name && r.currency === "EUR") ? "THOROUGHBRED" : "QUARTER HORSE";
  return { name, horse_id: String(5400000 + i * 137), breed, foaled: own ? own.foal_date : String(1996 + (i % 14)) };
});
// Two registered horses share this name (one Quarter Horse, one Paint), so "taken: 2 horses" can be seen.
REGISTERED.push({ name: "FAMOUS BABE", horse_id: "5512001", breed: "QUARTER HORSE", foaled: "2012" }, { name: "FAMOUS BABE", horse_id: "1033442", breed: "PAINT", foaled: "2009" },
  { name: "JETS BABE", horse_id: "5520777", breed: "QUARTER HORSE", foaled: "2018" });
const plain = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function nameCheck(b) {
  const want = plain(b.p_name);
  if (!want) return [];
  const exact = REGISTERED.filter((h) => plain(h.name) === want).map((h) => ({ ...h, exact: true }));
  const close = REGISTERED.filter((h) => plain(h.name) !== want && (lev(plain(h.name), want) <= 2 || (want.length >= 6 && plain(h.name).includes(want))))
    .slice(0, 25 - exact.length).map((h) => ({ ...h, exact: false }));
  return [...exact, ...close];
}

const PROGRAMS = {
  "FAMOUS LIL JET": ["Pink Buckle", "Ruby Buckle", "Future Fame Fall Sale Incentive", "Royal Crown", "Valley Classic"],
  "FRENCHMANS GUY": ["Pink Buckle", "Ruby Buckle", "Future Fame Fall Sale Incentive", "Royal Crown"],
  "SHAWNE BAY": ["Pink Buckle", "Future Fame Fall Sale Incentive"],
  "FAMOUS BAY": ["Ruby Buckle"],
  "SILVERADO SUNRISE": ["Pink Buckle", "Ruby Buckle", "Royal Crown"],
  "SIX MOVES": ["Pink Buckle", "Ruby Buckle"],
};
function stallionPrograms(b) {
  const list = PROGRAMS[String(b.p_stallion ?? "").toUpperCase().trim()];
  if (!list) return [];
  return list.flatMap((program) => ["2025", "2026"].map((year) => ({ program, year, status: "enrolled", discipline: "barrel",
    source_url: `https://www.${slug(program).replace(/-/g, "")}.com/stallions` })));
}

export function registry(name, body) {
  if (name === "__w4sales") { setMode(String(body.mode ?? "normal")); return { code: 200, body: { mode: mode() } }; }
  const fns = { horsegpt_sale_results: saleResults, horsegpt_sale_catalogs: catalogs, horsegpt_sale_price_stats: priceStats, horsegpt_name_check: nameCheck, horsegpt_stallion_programs: stallionPrograms };
  const fn = fns[name];
  if (!fn) return undefined;
  const m = mode();
  if (m === "fail") return { code: 500, body: { message: "sample failure" } };
  if (m === "missing") return { code: 404, body: { code: "PGRST202", message: `Could not find the function public.${name}` } };
  if (m === "empty") return { code: 200, body: [] };
  return { code: 200, body: fn(body) };
}

// ---------------- Sale notes and online auctions (HorseGPT APP side) ----------------

let t;
function seed() {
  const now = Date.now();
  const iso = (ms) => new Date(now + ms).toISOString();
  const H = 3600_000;
  const A1 = "a1000000-0000-4000-8000-000000000001";
  const A2 = "a1000000-0000-4000-8000-000000000002";
  const A3 = "a1000000-0000-4000-8000-000000000003";
  const lot = (id, auction_id, lot_no, title, opening, inc, current, bids, endsIn, status = "open", extra = {}) =>
    ({ id, auction_id, listing_id: randomUUID(), lot_no, title, opening_cents: opening, increment_cents: inc, current_cents: current, bid_count: bids,
      ends_at: iso(endsIn), status, photo_path: null, reserve_cents: null, leader: null, my_max: null, other_max: null, bids: [], ...extra });
  t = {
    sale_notes: [
      { id: randomUUID(), owner_id: ME, sale_result_id: null, sale_name: "Heritage Place Fall Sale 2026", lot: "112", horse_name: "FAMOUS JETS LADY", rating: 5, note: "Big hip, good walk. Ask for the X-rays.", created_at: iso(-30 * 24 * H) },
      { id: randomUUID(), owner_id: ME, sale_result_id: null, sale_name: "Heritage Place Fall Sale 2026", lot: "167", horse_name: "SHAWNE BAY STREAK", rating: 3, note: "Toes out a little on the left front.", created_at: iso(-30 * 24 * H) },
    ],
    auctions: [
      { id: A1, host_id: OTHER, profile_id: null, title: "Cedar Draw Winter Prospect Sale", description: "Weanlings and yearlings by proven barrel sires. Videos on each listing.",
        starts_at: iso(-48 * H), ends_at: iso(3 * H + 20 * 60_000), status: "live", terms: "Bids are binding offers. Buyer and seller settle payment and transport directly within 7 days. Coggins and health papers provided.", buyer_premium_pct: 0, created_at: iso(-72 * H) },
      { id: A2, host_id: OTHER, profile_id: null, title: "Red Hills Futurity Prospects Online", description: "Started 2-year-olds aimed at the 2027 futurities.",
        starts_at: iso(5 * 24 * H), ends_at: iso(7 * 24 * H), status: "live", terms: "Bids are binding offers. Payment between buyer and seller.", buyer_premium_pct: 0, created_at: iso(-24 * H) },
      { id: A3, host_id: OTHER, profile_id: null, title: "Fall Broodmare Online Sale", description: "Proven producers, some in foal.",
        starts_at: iso(-30 * 24 * H), ends_at: iso(-27 * 24 * H), status: "closed", terms: "Bids were binding offers.", buyer_premium_pct: 0, created_at: iso(-40 * 24 * H) },
    ],
    auction_lots: [
      lot("b1000000-0000-4000-8000-000000000001", A1, 1, "2025 sorrel filly by FAMOUS LIL JET", 500000, 25000, 875000, 9, 1 * 60_000 + 50_000, "open", { leader: OTHER }),
      lot("b1000000-0000-4000-8000-000000000002", A1, 2, "2025 bay colt by SHAWNE BAY", 250000, 25000, 400000, 5, 3 * H + 21 * 60_000, "open", { leader: OTHER, other_max: 600000, my_max: null, you_bid: true, reserve_cents: 450000 }),
      lot("b1000000-0000-4000-8000-000000000003", A1, 3, "2024 gray filly by FRENCHMANS GUY", 750000, 50000, 1100000, 12, 3 * H + 22 * 60_000, "open", { leader: ME, my_max: 1300000, reserve_cents: 1000000 }),
      lot("b1000000-0000-4000-8000-000000000004", A1, 4, "2025 palomino colt by SIX MOVES", 300000, 25000, null, 0, 3 * H + 23 * 60_000, "open", { reserve_cents: 500000 }),
      lot("b1000000-0000-4000-8000-000000000005", A2, 1, "2024 sorrel gelding by SILVERADO SUNRISE", 1000000, 50000, null, 0, 7 * 24 * H),
      lot("b1000000-0000-4000-8000-000000000006", A3, 1, "2015 bay mare by DASH TO GLORY, in foal to FAMOUS LIL JET", 1500000, 50000, 2350000, 14, -27 * 24 * H, "sold", { leader: OTHER }),
      lot("b1000000-0000-4000-8000-000000000007", A3, 2, "2012 sorrel mare by FRENCHMANS GUY", 800000, 50000, 950000, 4, -27 * 24 * H + 60_000, "passed", { leader: OTHER, reserve_cents: 1200000 }),
    ],
    listings: [
      { id: "c1000000-0000-4000-8000-000000000001", seller_id: ME, title: "2025 sorrel filly by FAMOUS LIL JET", kind: "horse_sale", price_cents: 1800000, status: "active", created_at: iso(-5 * 24 * H) },
      { id: "c1000000-0000-4000-8000-000000000002", seller_id: ME, title: "2024 bay gelding by SHAWNE BAY, started", kind: "horse_sale", price_cents: 1250000, status: "active", created_at: iso(-9 * 24 * H) },
      { id: "c1000000-0000-4000-8000-000000000003", seller_id: ME, title: "2019 palomino mare, proven producer", kind: "horse_sale", price_cents: null, status: "active", created_at: iso(-12 * 24 * H) },
    ],
  };
}
seed();

const unq = (v) => v.replace(/^"|"$/g, "");
function pass(row, key, expr) {
  if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(key)) return true;
  const [op, ...rest] = expr.split(".");
  const arg = rest.join(".");
  const val = row[key];
  if (op === "eq") return String(val) === unq(decodeURIComponent(arg));
  if (op === "neq") return String(val) !== unq(arg);
  if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(val));
  if (op === "is") return arg === "null" ? val == null : String(val) === arg;
  return true;
}
const filt = (rows, url) => rows.filter((r) => [...url.searchParams.entries()].every(([k, v]) => pass(r, k, v)));
const pick = (row, url) => {
  const sel = url.searchParams.get("select");
  if (!sel || sel === "*") return row;
  return Object.fromEntries(sel.split(",").map((c) => [c, row[c] ?? null]));
};
const isObj = (req) => String(req.headers.accept ?? "").includes("vnd.pgrst.object");

function table(req, url, body, name, opts = {}) {
  let rows = t[name];
  if (req.method === "GET") {
    if (mode() === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
    if (mode() === "missing") return { code: 404, body: { code: "PGRST205", message: `Could not find the table 'horsegpt.${name}' in the schema cache` } };
    if (mode() === "empty" && name !== "listings") rows = [];
    let out = filt(rows, url);
    const order = url.searchParams.get("order");
    if (order) { const [col, dir] = order.split("."); out = [...out].sort((a, b) => String(a[col] ?? "").localeCompare(String(b[col] ?? "")) * (dir === "desc" ? -1 : 1)); }
    const lim = Number(url.searchParams.get("limit") ?? 0);
    if (lim) out = out.slice(0, lim);
    out = out.map((r) => pick(r, url));
    return { code: 200, body: isObj(req) ? out[0] ?? null : out };
  }
  if (req.method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...(opts.owner ? { [opts.owner]: ME } : {}), ...r }));
    if (name === "auction_lots") for (const l of list) Object.assign(l, { title: listingTitle(l.listing_id), photo_path: null, reserve_cents: null, leader: null, my_max: null, other_max: null, bids: [] });
    t[name].push(...list);
    return { code: 201, body: list.map((r) => pick(r, url)) };
  }
  if (req.method === "PATCH") {
    const hit = filt(rows, url);
    for (const r of hit) Object.assign(r, body);
    return { code: 200, body: hit.map((r) => pick(r, url)) };
  }
  if (req.method === "DELETE") {
    const hit = new Set(filt(rows, url));
    t[name] = rows.filter((r) => !hit.has(r));
    return { code: 204, body: undefined };
  }
  return undefined;
}

function lotView(l) {
  return { lot_id: l.id, lot_no: l.lot_no, listing_id: l.listing_id, title: l.title, photo_path: l.photo_path, opening_cents: l.opening_cents,
    increment_cents: l.increment_cents, current_cents: l.current_cents, bid_count: l.bid_count, ends_at: l.ends_at, status: l.status,
    reserve_met: l.reserve_cents == null ? null : (l.current_cents ?? 0) >= l.reserve_cents, has_reserve: l.reserve_cents != null,
    you_lead: l.leader === ME, you_bid: l.leader === ME || Boolean(l.you_bid) || l.my_max != null, your_max_cents: l.my_max };
}

const err = (message, code = "HG_RULE") => ({ code: 400, body: { code: "22023", message: `${code}: ${message}` } });

function placeBid(b) {
  const l = t.auction_lots.find((x) => x.id === b.p_lot);
  if (!l) return err("no such lot", "HG_NOT_FOUND");
  const a = t.auctions.find((x) => x.id === l.auction_id);
  const now = Date.now();
  if (a?.host_id === ME) return err("you cannot bid on your own lot", "HG_OWN_LOT");
  if (a && Date.parse(a.starts_at) > now) return err("bidding has not started", "HG_AUCTION_NOT_OPEN");
  if (l.status !== "open" || Date.parse(l.ends_at) <= now) return err("bidding on this lot has ended", "HG_LOT_CLOSED");
  const amount = Number(b.p_amount_cents);
  const max = b.p_max_cents == null ? null : Number(b.p_max_cents);
  const min = l.bid_count ? l.current_cents + l.increment_cents : l.opening_cents;
  if (!(amount >= min)) return err(`the lowest bid now is $${(min / 100).toLocaleString("en-US")}`, "HG_BID_TOO_LOW");
  if (max != null && max < amount) return err("that maximum is too low", "HG_BAD_AMOUNT");
  l.you_bid = true;
  l.my_max = max ?? Math.max(amount, l.my_max ?? 0);
  l.bid_count += 1;
  if (l.other_max != null && l.other_max >= (max ?? amount)) {
    // Another bidder's top (proxy) bid is higher: it answers automatically.
    l.current_cents = Math.min(l.other_max, (max ?? amount) + l.increment_cents);
    l.leader = OTHER;
    l.bid_count += 1;
  } else {
    l.current_cents = l.other_max != null && l.other_max >= amount ? Math.min(max ?? amount, l.other_max + l.increment_cents) : amount;
    l.leader = ME;
  }
  if (Date.parse(l.ends_at) - now <= 120_000) l.ends_at = new Date(now + 120_000).toISOString();
  const v = lotView(l);
  return { code: 200, body: [{ current_cents: v.current_cents, you_lead: v.you_lead, ends_at: v.ends_at, reserve_met: v.reserve_met, bid_count: v.bid_count }] };
}

export function supabase(req, url, body) {
  if (url.pathname === "/__w4sales") {
    const m = url.searchParams.get("mode");
    if (m) setMode(m);
    if (url.searchParams.get("reset") === "1" || m) seed();
    return { code: 200, body: { mode: mode() } };
  }
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    const name = url.pathname.slice("/rest/v1/rpc/".length);
    if (!["auction_lots_view", "place_bid", "auction_lot_set_reserve"].includes(name)) return undefined;
    if (mode() === "fail") return { code: 500, body: { code: "XX000", message: "sample failure" } };
    if (mode() === "missing") return { code: 404, body: { code: "PGRST202", message: `Could not find the function horsegpt.${name}` } };
    if (name === "auction_lots_view") return { code: 200, body: mode() === "empty" ? [] : t.auction_lots.filter((l) => l.auction_id === body.p_auction).map(lotView) };
    if (name === "place_bid") return placeBid(body);
    const l = t.auction_lots.find((x) => x.id === body.p_lot);
    if (l) l.reserve_cents = Number(body.p_reserve_cents);
    return { code: 200, body: null };
  }
  const name = url.pathname.slice("/rest/v1/".length);
  if (name === "sale_notes") return table(req, url, body, name, { owner: "owner_id" });
  if (name === "auctions") return table(req, url, body, name, { owner: "host_id" });
  if (name === "auction_lots") return table(req, url, body, name);
  if (name === "listings" && req.method === "GET") return table(req, url, body, name);
  return undefined;
}
