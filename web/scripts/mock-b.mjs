// Dev-only stand-in data for the community screens (group b: fundraisers, jobs, rescue, meet, games), for screenshots
// and local click-through runs without a Supabase. Hooked into scripts/mock-supabase.mjs (scripts/mock-b.mjs). Sample data only: no real
// people, names are "Sample ...", places are made up. Also stands in for Stripe Checkout (test mode) at /v1/checkout/*.
//   GET /__community?mode=normal|empty|fail|minor   switches the sample world
import { randomUUID } from "node:crypto";
import { ME, day, PEOPLE, PROFILES, MY_PAGES, world } from "./mock-b/world.mjs";
export { EV_SOON, EV_NOW, CLS_NOW } from "./mock-b/world.mjs";

let mode = "normal";
let T = world(mode);
const checkouts = new Map();
const costOf = (top3) => 10 + 5 * Math.min(Math.max(top3 ?? 0, 0), 6);
const name = (u) => PEOPLE[u] ?? "Sample Member";
const withProfile = (r) => ({ ...r, profile: r.profile_id ? { ...PROFILES[r.profile_id] } : null });
const unq = (v) => v.replace(/^"|"$/g, "");
function test(row, key, expr) {
  const val = row[key];
  const i = expr.indexOf(".");
  const op = expr.slice(0, i);
  const arg = expr.slice(i + 1);
  switch (op) {
    case "eq": return String(val) === unq(arg);
    case "neq": return String(val) !== unq(arg);
    case "is": return arg === "null" ? val == null : String(val) === arg;
    case "in": return arg.replace(/^\(|\)$/g, "").split(",").map(unq).includes(String(val));
    case "ilike": { const re = new RegExp("^" + unq(arg).split("%").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$", "i"); return re.test(String(val ?? "")); }
    default: return true;
  }
}
const SKIP = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function filter(rows, params) {
  let out = rows.filter((r) => [...params.entries()].every(([k, v]) => SKIP.has(k) || test(r, k, v)));
  const order = params.get("order");
  if (order) {
    const keys = order.split(",").map((s) => s.split("."));
    out = [...out].sort((a, b) => { for (const [k, dir] of keys) { const x = a[k] ?? "", y = b[k] ?? ""; if (x < y) return dir === "desc" ? 1 : -1; if (x > y) return dir === "desc" ? -1 : 1; } return 0; });
  }
  const limit = Number(params.get("limit"));
  return limit ? out.slice(0, limit) : out;
}
const KEYS = { job_saves: ["user_id", "job_id"], meet_cards: ["user_id", "kind"], community_fan_scores: ["user_id", "entry_id"], fantasy_teams: ["user_id", "event_id"] };
const DEFAULTS = {
  fundraisers: () => ({ id: randomUUID(), created_by: ME, status: "open", photo_path: null, thank_you: null, ends_on: null, created_at: new Date().toISOString() }),
  jobs: () => ({ id: randomUUID(), poster_id: ME, status: "open", created_at: new Date().toISOString() }),
  rehoming_listings: () => ({ id: randomUUID(), owner_id: ME, status: "available", created_at: new Date().toISOString() }),
  meet_cards: () => ({ user_id: ME, disciplines: [], looking_for: [], visible: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
  job_saves: () => ({ user_id: ME, created_at: new Date().toISOString() }),
  community_fan_scores: () => ({ user_id: ME }),
};
const OWN = { fundraisers: (r) => MY_PAGES.includes(r.profile_id), jobs: (r) => r.poster_id === ME, rehoming_listings: (r) => r.owner_id === ME || MY_PAGES.includes(r.profile_id),
  meet_cards: (r) => r.user_id === ME, job_saves: (r) => r.user_id === ME, community_fan_scores: (r) => r.user_id === ME, job_applications: (r) => r.applicant_id === ME,
  rehoming_enquiries: (r) => r.sender_id === ME, fundraiser_donations: (r) => r.donor_id === ME };
const VISIBLE = { meet_cards: (r) => r.user_id === ME, community_fan_scores: (r) => r.user_id === ME, fantasy_teams: (r) => r.user_id === ME, job_saves: (r) => r.user_id === ME,
  fundraiser_donations: (r) => r.donor_id === ME || MY_PAGES.includes(T.fundraisers.find((f) => f.id === r.fundraiser_id)?.profile_id) };
function rest(req, table, url, body) {
  const rows = T[table];
  const visible = VISIBLE[table] ? rows.filter(VISIBLE[table]) : rows;
  const embed = (r) => (String(url.searchParams.get("select") ?? "").includes("profiles(") ? withProfile(r) : r);
  if (req.method === "GET") return [200, filter(visible, url.searchParams).map(embed)];
  if (req.method === "POST") {
    const list = (Array.isArray(body) ? body : [body]).map((r) => ({ ...(DEFAULTS[table]?.() ?? {}), ...r }));
    for (const r of list) {
      const k = KEYS[table];
      const i = k ? rows.findIndex((x) => k.every((c) => x[c] === r[c])) : -1;
      if (i >= 0) { if (!String(req.headers.prefer ?? "").includes("ignore-duplicates")) Object.assign(rows[i], r, { updated_at: new Date().toISOString() }); }
      else rows.push(r);
    }
    return [201, list.map(embed)];
  }
  if (req.method === "PATCH") {
    const hit = filter(rows, url.searchParams).filter(OWN[table] ?? (() => true));
    for (const r of hit) Object.assign(r, body);
    return [200, hit];
  }
  if (req.method === "DELETE") {
    const hit = new Set(filter(rows, url.searchParams).filter(OWN[table] ?? (() => true)));
    T[table] = rows.filter((r) => !hit.has(r));
    return [200, [...hit]];
  }
  return [405, { message: "not here" }];
}
const err = (message) => ({ __error: message });
const progress = (id) => {
  const paid = T.fundraiser_donations.filter((d) => d.fundraiser_id === id && d.status === "paid");
  return { fundraiser_id: id, raised_cents: paid.reduce((s, d) => s + d.amount_cents, 0), donors: new Set(paid.map((d) => d.donor_id)).size };
};
const cardOf = (u, kind) => T.meet_cards.find((c) => c.user_id === u && c.kind === kind && c.visible);
const waved = (a, b, k) => T.meet_waves.some((w) => w.from_id === a && w.to_id === b && w.kind === k);
const allowed = (u, k) => u !== ME && cardOf(u, k) && (k === "buddy" || (mode !== "minor" && cardOf(ME, "dating")));
const entryInfo = (e) => ({ entry_id: e.id, horse_name: e.horse_name, rider: e.rider });
function rpc(fn, b) {
  switch (fn) {
    case "sale_takes_cards": return true; // as while seller sign-up is off
    case "fundraiser_progress": return (b.p_ids ?? []).map(progress);
    case "fundraiser_donors": return T.fundraiser_donations.filter((d) => d.fundraiser_id === b.p_fundraiser && d.status === "paid")
      .sort((x, y) => y.paid_at.localeCompare(x.paid_at)).map((d) => ({ id: d.id, name: d.show_name ? name(d.donor_id) : null, amount_cents: d.amount_cents, message: d.message, paid_at: d.paid_at, mine: d.donor_id === ME }));
    case "donation_start": {
      const f = T.fundraisers.find((x) => x.id === b.p_fundraiser);
      if (!f || f.status !== "open") return err("HG_CLOSED: closed");
      const id = randomUUID();
      T.fundraiser_donations.push({ id, fundraiser_id: f.id, donor_id: ME, amount_cents: b.p_amount_cents, show_name: b.p_show_name, message: b.p_message, status: "pending", stripe_session: null, created_at: new Date().toISOString(), paid_at: null });
      return id;
    }
    case "donation_set_session": { const d = T.fundraiser_donations.find((x) => x.id === b.p_donation && x.donor_id === ME && !x.stripe_session); if (!d) return err("HG_NOT_FOUND"); d.stripe_session = b.p_session; return null; }
    case "donation_confirm": { const d = T.fundraiser_donations.find((x) => x.id === b.p_donation && x.donor_id === ME && x.stripe_session === b.p_session); if (!d) return err("HG_NOT_FOUND"); d.status = "paid"; d.paid_at = new Date().toISOString(); return d.fundraiser_id; }
    case "job_apply": {
      const j = T.jobs.find((x) => x.id === b.p_job);
      if (!j) return err("HG_NOT_FOUND"); if (j.poster_id === ME) return err("HG_OWN_ITEM"); if (j.status !== "open") return err("HG_CLOSED");
      const old = T.job_applications.find((a) => a.job_id === j.id && a.applicant_id === ME);
      if (old) old.note = b.p_note; else T.job_applications.push({ id: randomUUID(), job_id: j.id, applicant_id: ME, note: b.p_note, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "job_applicants": { const j = T.jobs.find((x) => x.id === b.p_job && x.poster_id === ME); return j ? T.job_applications.filter((a) => a.job_id === j.id).map((a) => ({ ...a, name: name(a.applicant_id) })) : []; }
    case "rehoming_enquire": {
      const l = T.rehoming_listings.find((x) => x.id === b.p_listing);
      if (!l) return err("HG_NOT_FOUND"); if (l.owner_id === ME) return err("HG_OWN_ITEM"); if (l.status === "adopted") return err("HG_CLOSED");
      const old = T.rehoming_enquiries.find((a) => a.listing_id === l.id && a.sender_id === ME);
      if (old) old.message = b.p_message; else T.rehoming_enquiries.push({ id: randomUUID(), listing_id: l.id, sender_id: ME, message: b.p_message, created_at: new Date().toISOString() });
      return randomUUID();
    }
    case "rehoming_enquiries_for": { const l = T.rehoming_listings.find((x) => x.id === b.p_listing && OWN.rehoming_listings(x)); return l ? T.rehoming_enquiries.filter((e) => e.listing_id === l.id).map((e) => ({ ...e, name: name(e.sender_id) })) : []; }
    case "is_minor_account": return mode === "minor";
    case "meet_browse": return T.meet_cards.filter((c) => c.kind === b.p_kind && c.visible && allowed(c.user_id, b.p_kind)
        && (!b.p_state || c.state === b.p_state) && (!b.p_discipline || c.disciplines.some((d) => d.toLowerCase() === b.p_discipline.toLowerCase())) && (!b.p_looking || c.looking_for.includes(b.p_looking)))
      .sort((x, y) => y.updated_at.localeCompare(x.updated_at))
      .map((c) => ({ user_id: c.user_id, name: name(c.user_id), headline: c.headline, about: c.about, disciplines: c.disciplines, city: c.city, state: c.state, looking_for: c.looking_for, i_waved: waved(ME, c.user_id, b.p_kind), waved_me: waved(c.user_id, ME, b.p_kind) }));
    case "meet_wave": if (!cardOf(ME, b.p_kind)) return err("HG_NO_CARD"); if (!allowed(b.p_to, b.p_kind)) return err("HG_NOT_FOUND");
      if (!waved(ME, b.p_to, b.p_kind)) T.meet_waves.push({ from_id: ME, to_id: b.p_to, kind: b.p_kind, created_at: new Date().toISOString() });
      return waved(b.p_to, ME, b.p_kind);
    case "meet_unwave": T.meet_waves = T.meet_waves.filter((w) => !(w.from_id === ME && w.to_id === b.p_to && w.kind === b.p_kind)); return null;
    case "meet_inbox": return T.meet_waves.filter((w) => w.to_id === ME && w.kind === b.p_kind && allowed(w.from_id, b.p_kind) && !waved(ME, w.from_id, b.p_kind))
      .map((w) => { const c = cardOf(w.from_id, b.p_kind); return { user_id: w.from_id, name: name(w.from_id), headline: c.headline, city: c.city, state: c.state, waved_at: w.created_at }; });
    case "meet_connections": return T.meet_waves.filter((w) => w.from_id === ME && w.kind === b.p_kind && waved(w.to_id, ME, b.p_kind) && allowed(w.to_id, b.p_kind))
      .map((w) => { const c = cardOf(w.to_id, b.p_kind); return { user_id: w.to_id, name: name(w.to_id), headline: c.headline, city: c.city, state: c.state, matched_at: w.created_at }; });
    case "community_events": return T.events.map((e) => ({ ...e, classes: T.classes.filter((c) => c.event_id === e.id).length, runs: T.entries.filter((n) => n.event_id === e.id).length,
      results_in: T.results.some((r) => r.event_id === e.id), my_team: T.fantasy_teams.some((t) => t.event_id === e.id && t.user_id === ME) }));
    case "fan_judge_classes": return T.classes.filter((c) => c.event_id === b.p_event).map((c) => ({ id: c.id, name: c.name, discipline: c.discipline,
      runs: T.entries.filter((e) => e.class_id === c.id).length, scored: T.community_fan_scores.filter((s) => s.class_id === c.id && s.user_id === ME).length, results_in: T.results.some((r) => r.class_id === c.id) }));
    case "fan_judge_runs": return T.entries.filter((e) => e.class_id === b.p_class).map((e) => {
      const off = T.results.find((r) => r.entry_id === e.id);
      const all = T.community_fan_scores.filter((s) => s.entry_id === e.id);
      return { ...entryInfo(e), draw: e.draw_position, my_score: T.community_fan_scores.find((s) => s.entry_id === e.id && s.user_id === ME)?.score ?? null,
        official_score: off?.score ?? null, official_place: off?.place ?? null, official_time: null, no_time_code: off?.no_time_code ?? null,
        crowd_avg: off && all.length ? Math.round((all.reduce((s, x) => s + Number(x.score), 0) / all.length) * 100) / 100 : null, crowd_n: off ? all.length : null };
    });
    case "fantasy_entries": { const team = T.fantasy_teams.find((t) => t.event_id === b.p_event && t.user_id === ME);
      return T.entries.filter((e) => e.event_id === b.p_event).map((e) => ({ ...entryInfo(e), class_name: T.classes.find((c) => c.id === e.class_id).name, top3: e.top3, cost: costOf(e.top3), picked: Boolean(team?.picks.includes(e.id)) })); }
    case "fantasy_save": {
      const ev = T.events.find((e) => e.id === b.p_event);
      if (!ev) return err("HG_NOT_FOUND"); if (ev.starts_on <= day(0)) return err("HG_LOCKED");
      const picks = b.p_picks ?? [];
      if (picks.length < 1 || picks.length > 5) return err("HG_PICKS");
      const cost = picks.reduce((s, p) => s + costOf(T.entries.find((e) => e.id === p)?.top3), 0);
      if (cost > 100) return err("HG_BUDGET");
      const old = T.fantasy_teams.find((t) => t.event_id === ev.id && t.user_id === ME);
      if (old) Object.assign(old, { picks, cost }); else T.fantasy_teams.push({ user_id: ME, event_id: ev.id, picks, cost });
      return cost;
    }
    case "fantasy_board": { const ev = T.events.find((e) => e.id === b.p_event); const started = ev && ev.starts_on <= day(0);
      return T.fantasy_teams.filter((t) => t.event_id === b.p_event && (started || t.user_id === ME)).map((t) => ({ user_id: t.user_id, name: name(t.user_id), picks: t.picks, mine: t.user_id === ME })); }
    case "fantasy_results": return T.results.filter((r) => r.event_id === b.p_event).map((r) => ({ entry_id: r.entry_id, go_round: r.go_round, place: r.place, no_time_code: r.no_time_code }));
    default: return undefined;
  }
}
// A plain placeholder picture for sample photos (no real photos in the repo).
function svg(path) {
  const hues = { hay: 38, arena: 28, biscuit: 20, dottie: 200, rio: 10 };
  const key = Object.keys(hues).find((k) => path.includes(k));
  const h = hues[key] ?? 160;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${h},45%,82%)"/><stop offset="1" stop-color="hsl(${h},35%,62%)"/></linearGradient></defs><rect width="800" height="500" fill="url(#g)"/><path d="M0 380 Q200 330 400 370 T800 350 V500 H0Z" fill="hsl(${h},30%,45%)" opacity=".55"/><g fill="none" stroke="hsl(${h},30%,25%)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".55" transform="translate(330 150) scale(6)"><path d="M6.5 20.5C4.6 18.6 3.5 15.6 3.5 12.5c0-5 3.8-9 8.5-9s8.5 4 8.5 9c0 3.1-1.1 6.1-3 8"/></g></svg>`;
}
function stripePage(id) {
  const s = checkouts.get(id);
  if (!s) return "<!doctype html><title>Not found</title><p>No such checkout.</p>";
  const done = s.success_url.replace("{CHECKOUT_SESSION_ID}", id);
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stripe test checkout</title>
<style>body{font-family:system-ui,sans-serif;background:#f6f9fc;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border-radius:12px;box-shadow:0 2px 12px #0002;padding:32px;max-width:380px;width:90%}h1{font-size:20px}p{color:#425466}.amt{font-size:32px;font-weight:700;color:#0a2540}button,a.b{display:block;width:100%;padding:14px;border-radius:8px;border:0;background:#635bff;color:#fff;font-size:17px;font-weight:600;text-align:center;text-decoration:none;margin-top:16px}a.c{display:block;text-align:center;margin-top:14px;color:#635bff}.t{background:#fff4e5;color:#8a4b00;border-radius:6px;padding:6px 10px;font-size:13px;display:inline-block}</style></head>
<body><main><span class="t">TEST MODE</span><h1>${s.name}</h1><p class="amt">$${(s.amount_total / 100).toFixed(2)}</p><p>Card 4242 4242 4242 4242 (test)</p>
<form method="post" action="/v1/checkout/sessions/${id}/pay"><button type="submit">Pay $${(s.amount_total / 100).toFixed(2)}</button></form>
<a class="c" href="${s.cancel_url}">Cancel</a></main><script>window.__done=${JSON.stringify(done)}</script></body></html>`;
}
/** Handles a request if it belongs to the community stand-in. Returns true when it answered. */
export function communityRoute(req, res, url, body, raw, send) {
  const p = url.pathname;
  if (p === "/__community") {
    mode = url.searchParams.get("mode") ?? "normal";
    T = world(mode === "fail" || mode === "minor" ? "normal" : mode);
    return send(res, 200, { mode }), true;
  }
  // Stripe stand-in
  if (p === "/v1/checkout/sessions" && req.method === "POST") {
    const f = new URLSearchParams(raw);
    const id = `cs_test_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
    const host = req.headers.host;
    const s = { id, url: `http://${host}/__gift/${id}`, payment_status: "unpaid", amount_total: Number(f.get("line_items[0][price_data][unit_amount]")),
      currency: f.get("line_items[0][price_data][currency]"),
      name: f.get("line_items[0][price_data][product_data][name]"), success_url: f.get("success_url"), cancel_url: f.get("cancel_url"),
      metadata: { donation_id: f.get("metadata[donation_id]"), fundraiser_id: f.get("metadata[fundraiser_id]") } };
    checkouts.set(id, s);
    return send(res, 200, s), true;
  }
  let m = /^\/v1\/checkout\/sessions\/([A-Za-z0-9_]+)\/pay$/.exec(p);
  if (m && req.method === "POST") {
    const s = checkouts.get(m[1]);
    if (!s) return send(res, 404, {}), true;
    s.payment_status = "paid";
    res.writeHead(303, { Location: s.success_url.replace("{CHECKOUT_SESSION_ID}", s.id) });
    return res.end(), true;
  }
  m = /^\/v1\/checkout\/sessions\/([A-Za-z0-9_]+)$/.exec(p);
  if (m && req.method === "GET") {
    const s = checkouts.get(m[1]);
    return (s ? send(res, 200, s) : send(res, 404, { error: { message: "No such checkout.session" } })), true;
  }
  m = /^\/__gift\/([A-Za-z0-9_]+)$/.exec(p);
  if (m) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(stripePage(m[1])), true;
  }
  // Photos: sign community photo paths and serve a placeholder picture for them.
  if (p.startsWith("/storage/v1/object/sign/photos") && (body.paths ?? []).some((x) => String(x).includes("/community/"))) {
    return send(res, 200, body.paths.map((x) => ({ path: x, signedURL: `/object/mock-photo/${x}`, error: null }))), true;
  }
  if (p.startsWith("/storage/v1/object/mock-photo/")) {
    res.writeHead(200, { "Content-Type": "image/svg+xml" });
    return res.end(svg(p)), true;
  }
  // Rows and functions
  if (p === "/rest/v1/profiles" && req.method === "GET" && String(url.searchParams.get("kind") ?? "").startsWith("in.")) {
    return send(res, 200, mode === "empty" ? [] : MY_PAGES.map((id) => ({ id, ...PROFILES[id] }))), true;
  }
  const table = p.slice("/rest/v1/".length);
  if (p.startsWith("/rest/v1/") && table in T && !["events", "classes", "entries", "results"].includes(table)) {
    if (mode === "fail") return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    const [code, out] = rest(req, table, url, body);
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    return send(res, code, single ? out[0] ?? null : out), true;
  }
  if (p.startsWith("/rest/v1/rpc/")) {
    const fn = p.slice("/rest/v1/rpc/".length);
    if (mode === "fail" && fn !== "is_minor_account") {
      const r = rpc(fn, body);
      if (r !== undefined) return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    }
    const out = rpc(fn, body);
    if (out === undefined) return false;
    if (out && typeof out === "object" && "__error" in out) return send(res, 400, { code: "P0001", message: out.__error }), true;
    return send(res, 200, out), true;
  }
  return false;
}