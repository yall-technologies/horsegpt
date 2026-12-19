// Wave 4 test stand-in: marketplace (HorseGPT APP tables and functions from Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA, section B).
// Sample data only: sellers are invented farm pages or "Member 2201"; horse names are invented, sires are public
// registry names. Control: GET /__w4market?mode=normal|empty|fail|missing   GET /__w4market?reset=1
import { randomUUID } from "node:crypto";
import { ME, P1, P3, THREAD, SELLERS, ahead, seedState } from "./market-seed.mjs";

let st = seedState();
let mode = "normal";
const ok = (body, code = 200) => ({ code, body });
const fail = () => ({ code: 500, body: { code: "XX000", message: "sample failure" } });
const missingFn = (n) => ({ code: 404, body: { code: "PGRST202", message: `Could not find the function horsegpt.${n}` } });
const missingTable = (n) => ({ code: 404, body: { code: "PGRST205", message: `Could not find the table 'horsegpt.${n}' in the schema cache` } });
const wantsOne = (req) => String(req.headers.accept ?? "").includes("vnd.pgrst.object");
const unq = (v) => v.replace(/^"|"$/g, "");
function where(rows, url) {
  return rows.filter((r) => [...url.searchParams.entries()].every(([k, v]) => {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) return true;
    const [op, ...rest] = v.split(".");
    const arg = rest.join(".");
    if (op === "eq") return String(r[k]) === unq(arg);
    if (op === "is") return arg === "null" ? r[k] == null : String(r[k]) === arg;
    if (op === "in") return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(r[k]));
    return true;
  }));
}
const isFeat = (l) => Boolean(l.featured_until && Date.parse(l.featured_until) > Date.now());
const age = (l) => (l.foal_year ? new Date().getUTCFullYear() - l.foal_year : null);
function card(l) {
  const s = SELLERS[l.seller_id] ?? { label: "Member 3310" };
  return { id: l.id, kind: l.kind, title: l.title, price_cents: l.price_cents, price_mode: l.price_mode, breed: l.breed, sex: l.sex, color: l.color, foal_year: l.foal_year,
    city: l.city, state: l.state, photo_path: l.photos[0]?.path ?? null, featured: isFeat(l), saved: st.saves.some((x) => x.user_id === ME && x.listing_id === l.id),
    seller_label: s.label, created_at: l.created_at };
}
function search(b) {
  const q = (b.p_q ?? "").toLowerCase();
  let rows = st.listings.filter((l) => l.status === "active"
    && (!b.p_kind || l.kind === b.p_kind)
    && (!q || [l.title, l.sire, l.dam, l.description, l.breed, JSON.stringify(l.details)].some((t) => String(t ?? "").toLowerCase().includes(q)))
    && (!b.p_breed || l.breed === b.p_breed) && (!b.p_sex || l.sex === b.p_sex)
    && (!b.p_discipline || (l.disciplines ?? []).includes(b.p_discipline)) && (!b.p_state || l.state === b.p_state)
    && (b.p_min_cents == null || (l.price_cents ?? -1) >= b.p_min_cents) && (b.p_max_cents == null || (l.price_cents != null && l.price_cents <= b.p_max_cents))
    && (b.p_min_age == null || (age(l) ?? -1) >= b.p_min_age) && (b.p_max_age == null || (age(l) != null && age(l) <= b.p_max_age)));
  const newest = (a, c) => c.created_at.localeCompare(a.created_at);
  const price = (l) => l.price_cents ?? Number.MAX_SAFE_INTEGER;
  rows.sort(b.p_sort === "price_low" ? (a, c) => price(a) - price(c) : b.p_sort === "price_high" ? (a, c) => (c.price_cents ?? -1) - (a.price_cents ?? -1)
    : b.p_sort === "new" ? newest : (a, c) => Number(isFeat(c)) - Number(isFeat(a)) || newest(a, c));
  const total = rows.length;
  rows = rows.slice(b.p_offset ?? 0, (b.p_offset ?? 0) + (b.p_limit ?? 24));
  return rows.map((l) => ({ ...card(l), total_count: total }));
}
function rpc(name, b) {
  switch (name) {
    case "market_search": return ok(mode === "empty" ? [] : search(b));
    case "market_listing": {
      const l = st.listings.find((x) => x.id === b.p_id && (x.status === "active" || x.seller_id === ME));
      if (!l) return ok([]);
      l.views += 1;
      const s = SELLERS[l.seller_id] ?? { label: "Member 3310" };
      return ok([{ ...l, seller_label: s.label, seller_profile_slug: s.slug, seller_rating: s.rating, seller_reviews: s.reviews, is_mine: l.seller_id === ME,
        saved: st.saves.some((x) => x.user_id === ME && x.listing_id === l.id), lot_id: null, current_cents: null, ends_at: null, reserve_met: null }]);
    }
    case "listing_contact": {
      const l = st.listings.find((x) => x.id === b.p_listing);
      if (!l) return ok({ code: "P0001", message: "That ad isn't open" }, 400);
      if (l.seller_id === ME) return ok({ code: "P0001", message: "HG_OWN_LISTING: you can't contact yourself" }, 400);
      const id = randomUUID();
      st.inquiries.push({ id, listing_id: l.id, buyer_id: ME, kind: b.p_kind, body: b.p_body, offer_cents: b.p_offer_cents, status: "open", dm_thread_id: THREAD, created_at: new Date().toISOString() });
      return ok(id);
    }
    case "my_listing_inquiries": {
      if (mode === "empty") return ok([]);
      const mine = new Set(st.listings.filter((l) => l.seller_id === ME).map((l) => l.id));
      return ok(st.inquiries.filter((q) => mine.has(q.listing_id)).sort((a, c) => c.created_at.localeCompare(a.created_at)).map((q) => ({
        ...q, listing_title: st.listings.find((l) => l.id === q.listing_id)?.title, buyer_label: SELLERS[q.buyer_id]?.label ?? "Member 3310",
        lead_id: q.id, lead_status: st.leads[q.id] ?? "new" })));
    }
    case "feature_listing_start": return ok(randomUUID());
    case "people_page_state": return b.p_page === P1 ? ok([{ my_access: null, my_line_id: null, claimed: true, frozen: false, lease_open: false, lien_on_file: false, cooldown_until: null }]) : undefined;
    case "horse_health_list": return b.p_horse_ref === "a-5a1e0000-0000-4000-8000-000000000001" ? ok([
      { id: "h1", kind: "Vet exam", title: "Pre-purchase exam, flexion tests clean", done_on: "2026-10-02", due_on: null },
      { id: "h2", kind: "Vaccine", title: "Spring vaccines (EWT, WNV, flu/rhino)", done_on: "2026-03-14", due_on: null },
      { id: "h3", kind: "Coggins", title: "Coggins, negative", done_on: "2026-02-20", due_on: "2027-02-20" }]) : undefined;
    case "horse_files_list": return b.p_horse_ref === "a-5a1e0000-0000-4000-8000-000000000001" ? ok([
      { id: "f1", title: "Front feet X-rays, 4 views", kind: "X-ray", added_at: "2026-10-02T15:00:00Z" },
      { id: "f2", title: "Coggins certificate", kind: "PDF", added_at: "2026-02-21T15:00:00Z" }]) : undefined;
    default: return undefined;
  }
}
const MY_HORSES = [
  ["11111111-1111-4111-8111-000000000002", "Rio", "Quarter Horse", "mare", "Bay", 2016, "SAMPLE IRON BLAZE", "SAMPLE RIO MARE"],
  ["11111111-1111-4111-8111-000000000003", "Pepper", "Quarter Horse", "mare", "Palomino", 2019, "SAMPLE GOLDEN DRIFTER", "SAMPLE PEPPER DAM"],
  ["11111111-1111-4111-8111-000000000004", "Tuff", "Quarter Horse", "gelding", "Bay", 2014, "SAMPLE RUSTY DRIFTER", "SAMPLE TUFF DAM"],
].map(([id, name, breed, sex, color, foal_year, sire, dam]) => ({ id, name, breed, sex, color, foal_year, sire, dam, registry_ref: null }));
function table(req, url, name, body) {
  const m = req.method;
  const one = wantsOne(req);
  const out = (rows, code = 200) => ok(one ? rows[0] ?? null : rows, code);
  switch (name) {
    case "listings": {
      if (m === "GET") return out(mode === "empty" ? [] : where(st.listings, url).filter((l) => l.status === "active" || l.seller_id === ME));
      if (m === "POST") {
        const rows = (Array.isArray(body) ? body : [body]).map((r) => ({ views: 0, created_at: new Date().toISOString(), featured_until: null, expires_at: ahead(60), seller_id: ME, ...r }));
        st.listings.push(...rows);
        return out(rows, 201);
      }
      if (m === "PATCH") { const hit = where(st.listings, url).filter((l) => l.seller_id === ME); hit.forEach((l) => Object.assign(l, body, { updated_at: new Date().toISOString() })); return out(hit); }
      return undefined;
    }
    case "listing_saves": {
      if (m === "GET") return out(mode === "empty" ? [] : where(st.saves, url));
      if (m === "POST") { for (const r of Array.isArray(body) ? body : [body]) if (!st.saves.some((s) => s.listing_id === r.listing_id)) st.saves.unshift({ ...r, user_id: ME, created_at: new Date().toISOString() }); return ok([], 201); }
      if (m === "DELETE") { const hit = new Set(where(st.saves, url)); st.saves = st.saves.filter((s) => !hit.has(s)); return ok(null, 204); }
      return undefined;
    }
    case "listing_alerts": {
      if (m === "GET") return out(mode === "empty" ? [] : where(st.alerts, url));
      if (m === "POST") { const r = { id: randomUUID(), created_at: new Date().toISOString(), ...body, owner_id: ME }; st.alerts.unshift(r); return out([r], 201); }
      if (m === "PATCH") { const hit = where(st.alerts, url); hit.forEach((a) => Object.assign(a, body)); return out(hit); }
      if (m === "DELETE") { const hit = new Set(where(st.alerts, url)); st.alerts = st.alerts.filter((a) => !hit.has(a)); return ok(null, 204); }
      return undefined;
    }
    case "listing_inquiries": return m === "GET" ? out(where(st.inquiries, url)) : undefined;
    case "sales_leads": {
      if (m !== "PATCH") return undefined;
      const id = unq((url.searchParams.get("id") ?? "").replace(/^eq\./, ""));
      if (!(id in st.leads)) return undefined;
      st.leads[id] = body.status;
      return out([{ id, status: body.status }]);
    }
    case "seller_reviews": {
      if (m === "GET") return out(where(st.reviews, url).sort((a, c) => c.created_at.localeCompare(a.created_at)));
      if (m === "POST") {
        const ask = st.inquiries.some((q) => q.buyer_id === ME && q.listing_id === body.listing_id);
        if (!ask) return ok({ code: "42501", message: "new row violates row-level security policy" }, 403);
        if (st.reviews.some((r) => r.reviewer_id === ME && r.listing_id === body.listing_id)) return ok({ code: "23505", message: "duplicate" }, 409);
        const r = { id: randomUUID(), reviewer_id: ME, reply: null, created_at: new Date().toISOString(), ...body };
        st.reviews.unshift(r);
        return out([r], 201);
      }
      if (m === "PATCH") { const hit = where(st.reviews, url); hit.forEach((r) => Object.assign(r, body)); return out(hit); }
      return undefined;
    }
    case "profiles": {
      // Seller pages for the sample sellers (the rest of profiles is answered by the care stand-in).
      if (m !== "GET") return undefined;
      const all = [{ id: P1, slug: "sample-ranch-performance", name: "Sample Ranch Performance Horses", kind: "farm" }, { id: P3, slug: "red-mesa-tack", name: "Red Mesa Tack", kind: "business" }];
      const hit = where(all, url);
      return hit.length ? out(hit) : undefined;
    }
    case "animals": {
      if (m === "GET" && (url.searchParams.get("select") ?? "").includes("sire,dam") && url.searchParams.get("owner_id") === `eq.${ME}`) return out(MY_HORSES);
      return undefined;
    }
    case "listing_shared_records": {
      const l = st.listings.find((x) => x.id === b.p_listing);
      if (!l || !l.share_records || !l.animal_id) return ok([]);
      return ok([
        { section: "health", id: randomUUID(), kind: "vaccine", title: "Spring vaccines (EWT, WNV, rabies)", on_date: "2026-04-02" },
        { section: "health", id: randomUUID(), kind: "coggins", title: "Coggins negative", on_date: "2026-03-18" },
        { section: "health", id: randomUUID(), kind: "farrier", title: "Reset, front shoes", on_date: "2026-11-20" },
        { section: "file", id: randomUUID(), kind: "xray", title: "Pre-purchase X-rays (front feet, hocks)", on_date: "2026-10-05" },
        { section: "file", id: randomUUID(), kind: "registration", title: "Registration papers", on_date: "2026-01-12" },
      ]);
    }
    default: return undefined;
  }
}
const MARKET_TABLES = new Set(["listings", "listing_saves", "listing_alerts", "listing_inquiries", "seller_reviews", "listing_feature_orders"]);
const MARKET_FNS = new Set(["market_search", "market_listing", "listing_contact", "my_listing_inquiries", "feature_listing_start", "listing_shared_records"]);
// ---------- Sample photos (drawn, no real photos) ----------
const COATS = ["#6B3E26", "#8A4B2A", "#3B2A22", "#C99A4B", "#A0A0A0", "#7A5230"];
function svgFor(path) {
  const n = [...path].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const coat = COATS[n % COATS.length];
  const sky = ["#DCEBEA", "#EAF1F4", "#F3E9D8"][n % 3];
  const ground = ["#C9B98F", "#B8C59A", "#D4C4A0"][n % 3];
  let thing;
  if (path.includes("/tack")) thing = `<path d="M260 330c40-70 160-90 250-60 40 14 60 40 50 70l-20 40H300z" fill="#7A4A2A"/><path d="M330 300c30-40 110-50 150-30" stroke="#4E2E18" stroke-width="10" fill="none"/><rect x="420" y="370" width="14" height="90" fill="#5A3A20"/><circle cx="427" cy="470" r="18" fill="none" stroke="#9B8B6B" stroke-width="6"/>`;
  else if (path.includes("/trailer")) thing = `<rect x="170" y="250" width="440" height="170" rx="18" fill="#E6E6E2" stroke="#8C8C86" stroke-width="4"/><rect x="200" y="280" width="90" height="40" rx="6" fill="#9AB"/><rect x="330" y="280" width="90" height="40" rx="6" fill="#9AB"/><circle cx="300" cy="430" r="30" fill="#333"/><circle cx="380" cy="430" r="30" fill="#333"/><path d="M610 330h70" stroke="#666" stroke-width="10"/>`;
  else if (path.includes("/barn")) thing = `<path d="M220 420V290l140-90 140 90v130z" fill="#9C3B2E"/><rect x="320" y="320" width="80" height="100" fill="#F4EFE6"/><path d="M320 320l80 100M400 320l-80 100" stroke="#9C3B2E" stroke-width="6"/><path d="M520 420V330h200v90" fill="#B9A98A"/>`;
  else if (path.includes("/panels")) thing = [0, 1, 2, 3].map((i) => `<rect x="${150 + i * 130}" y="280" width="120" height="120" fill="none" stroke="#7B8A8E" stroke-width="8"/><path d="M${150 + i * 130} 320h120M${150 + i * 130} 360h120" stroke="#7B8A8E" stroke-width="6"/>`).join("");
  else thing = `<g fill="${coat}"><ellipse cx="400" cy="320" rx="150" ry="62"/><path d="M520 300c30-50 60-90 95-110l25 10c-10 30-35 55-60 80l-20 40z"/><ellipse cx="628" cy="198" rx="34" ry="20" transform="rotate(25 628 198)"/><rect x="285" y="350" width="22" height="120" rx="8"/><rect x="330" y="355" width="22" height="115" rx="8"/><rect x="455" y="352" width="22" height="118" rx="8"/><rect x="500" y="350" width="22" height="120" rx="8"/><path d="M255 300c-40 10-55 60-45 110" stroke="${coat}" stroke-width="16" fill="none" stroke-linecap="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><rect width="800" height="600" fill="${sky}"/><rect y="400" width="800" height="200" fill="${ground}"/><path d="M0 400c150-40 300-30 420-10s260 10 380-20v30H0z" fill="${ground}" opacity=".7"/>${thing}</svg>`;
}
// The mock's own reply helper only sends JSON, so images and CORS preflights are written here directly.
function raw(req, code, headers, text) {
  const res = req.socket?._httpMessage;
  if (!res || res.headersSent) return undefined;
  res.writeHead(code, { "Access-Control-Allow-Origin": "*", ...headers });
  res.end(text);
  res.writeHead = () => res;
  res.end = () => res;
  return { code, body: null };
}
export function supabase(req, url, body) {
  const p = url.pathname;
  if (p === "/__w4market") {
    if (url.searchParams.get("reset")) st = seedState();
    if (url.searchParams.get("mode")) mode = url.searchParams.get("mode");
    return ok({ mode, listings: st.listings.length });
  }
  if (req.method === "OPTIONS" && (p.startsWith("/storage/v1/object/listings") || p.startsWith("/functions/v1/"))) {
    return raw(req, 204, { "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS", "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] ?? "*", "Access-Control-Max-Age": "600" }, "");
  }
  if (p.startsWith("/storage/v1/object/sign/listings") && req.method === "POST") {
    return ok((body.paths ?? []).map((path) => ({ path, signedURL: `/object/sign/listings/${path}?token=sample`, error: null })));
  }
  if (p.startsWith("/storage/v1/object/sign/listings/") && req.method === "GET") {
    return raw(req, 200, { "Content-Type": "image/svg+xml", "Cache-Control": "max-age=3600" }, svgFor(p));
  }
  if (p.startsWith("/storage/v1/object/listings/") && (req.method === "POST" || req.method === "PUT")) {
    return ok({ Id: randomUUID(), Key: p.slice("/storage/v1/object/".length) });
  }
  if (p === "/functions/v1/stripe-checkout" && body?.action === "featured_ad") {
    return mode === "fail" ? fail() : ok({ url: "/market/mine?featured=1" });
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const name = p.slice("/rest/v1/rpc/".length);
    if (MARKET_FNS.has(name)) {
      if (mode === "fail") return fail();
      if (mode === "missing") return missingFn(name);
    }
    return rpc(name, body);
  }
  if (p.startsWith("/rest/v1/")) {
    const name = p.slice("/rest/v1/".length);
    if (MARKET_TABLES.has(name)) {
      if (mode === "fail") return fail();
      if (mode === "missing") return missingTable(name);
    }
    return table(req, url, name, body);
  }
  return undefined;
}