// Dev/test stand-in for wave 2 group d (never used in production): vet practice tools and barn online payments.
// Sample people only. Hooked into scripts/mock-supabase.mjs with one line; rows follow the real column names of
// 20261216130000_horsegpt_barn_care.sql. It also plays Stripe (TEST MODE look-alike) for the pay flow.
//   Off until the first GET /__w2d?as=vet|owner|barn|client&mode=normal|empty|fail ; each call resets the sample data.
//     vet    the signed-in sample member is a vet: two horses shared with them (Pepper: can edit, Tuff: read only), a practice page, one past exam
//     owner  the member owns Pepper; a vet's exam is on the horse; the vet's bill is waiting under Bills
//     barn   the member owns the barn "Sample Barn": a client, a horse on a board plan, a billable expense not yet on an invoice
//     client the member is a client of "Sample Barn": one bill to pay, one already paid
//   GET /__w2d?accept=1   the owner accepts the client invite from the vet (the horse owner joins the practice as a client)
// Stripe look-alike, served on this same port under /__stripe (the app is started with STRIPE_API_BASE=http://localhost:PORT/__stripe):
//   POST /__stripe/v1/checkout/sessions    -> { id, url } (url is a fake card page here); checks the line items add up
//   GET  /__stripe/v1/events/:id           -> the stored event (the webhook re-fetches it, like it does with the real Stripe)
//   GET  /__stripe/pay/:session            -> a fake "pay with the test card" page; its button posts to /__stripe/complete/:session
//   GET  /__stripe/complete/:session       -> marks the session paid, sends the SIGNED webhook to the app, redirects to success_url
//   GET  /__stripe/deliver?session=..&amount=..&times=2&event=..  -> send a webhook yourself (wrong amount, same event twice)
// Needs MOCK_APP_URL (the app, default http://localhost:3000) and STRIPE_WEBHOOK_SECRET in the mock's environment.
import { createHmac, randomUUID } from "node:crypto";
import { query } from "./mock-care.mjs";

const TZ = "America/Chicago";
const ymd = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const TODAY = ymd(new Date());
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const OWNER = "aaaaaaaa-0000-4000-8000-000000000001", CLIENT = "aaaaaaaa-0000-4000-8000-000000000002", VET = "aaaaaaaa-0000-4000-8000-000000000003";
const PEPPER = "11111111-1111-4111-8111-000000000003", TUFF = "11111111-1111-4111-8111-000000000004", RIO = "11111111-1111-4111-8111-000000000005";
const BARN = "bbbbbbbb-0000-4000-8000-000000000001", PRACTICE = "bbbbbbbb-0000-4000-8000-000000000002";
const PRO = "cccccccc-0000-4000-8000-000000000001";
const TABLES = ["animals", "horse_shares", "providers", "provider_horses", "care_records", "calendar_events", "care_helper_asks", "medication_plans", "expenses",
  "expense_splits", "outbreak_alerts", "invoice_lines", "invoice_payments", "client_invoices", "board_plans", "profiles"];
const RPCS = ["my_care_horses", "my_barns", "barn_team", "care_record_add", "invoice_send", "invoice_mark_paid", "invoice_card_paid", "invoice_pay_notes", "board_billing_run", "care_invite_create",
  "calendar_range", "money_report", "care_report"];

export function w2dMock(userId, port) {
  let on = false, as = "vet", mode = "normal", t, team, sessions, events, invites, accepted;
  const APP = () => (process.env.MOCK_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const SELF = `http://localhost:${port}`;

  function seed() {
    t = Object.fromEntries(TABLES.map((k) => [k, []]));
    sessions = new Map(); events = new Map(); invites = new Map(); accepted = false;
    const animal = (id, name, owner) => t.animals.push({ id, owner_id: owner, name, barn_name: null, breed: "Quarter Horse", sex: "mare", color: "Palomino", foal_year: 2019, registry_ref: null, hidden_at: null, created_at: "2026-01-01T00:00:00Z" });
    const profile = (id, name, kind, owner) => t.profiles.push({ id, name, kind, owner_id: owner, slug: name.toLowerCase().replace(/\W+/g, "-"), visibility: "members", created_at: "2026-01-01T00:00:00Z" });
    const rec = (animalId, by, daysAgo, title, kind, details, extra = {}) => { const id = randomUUID(); t.care_records.push({ id, animal_id: animalId, area_code: "health", kind, occurred_on: addDays(TODAY, -daysAgo), title, details, created_by: by, provider_id: null, created_at: `${addDays(TODAY, -daysAgo)}T15:00:00Z`, ...extra }); return id; };
    const invoice = (barn, client, status, lines, extra = {}) => {
      const id = randomUUID();
      t.client_invoices.push({ id, kind: "invoice", barn_id: barn, client_user_id: client, number: status === "draft" ? null : `${TODAY.slice(0, 4)}12-${id.slice(0, 6).toUpperCase()}`, period_start: TODAY.slice(0, 8) + "01", period_end: TODAY, status, issued_on: status === "draft" ? null : addDays(TODAY, -5),
        due_on: addDays(TODAY, 10), paid_on: null, notes: null, created_by: barn === BARN ? OWNER : VET, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...extra });
      for (const [description, cents, animal_id, source_kind, care_record_id] of lines) line(id, description, cents, animal_id, source_kind, care_record_id);
      return id;
    };
    const line = (invoice_id, description, cents, animal_id = null, source_kind = "other", care_record_id = null) =>
      t.invoice_lines.push({ id: randomUUID(), invoice_id, animal_id, description, qty: 1, unit_cents: cents, amount_cents: cents, source_kind, expense_id: null, care_record_id, created_at: new Date().toISOString() });
    seed.line = line;
    team = [];
    const member = (user_id, display_name, role, owner = false) => team.push({ member_id: owner ? null : randomUUID(), user_id, display_name, role, can_see_health: true, can_see_money: owner, can_edit: owner, all_horses: owner, horse_ids: [], acts_for_owner: owner, accepted_at: "2026-01-01T00:00:00Z" });
    if (mode === "empty" && as !== "vet") return;

    if (as === "vet") {
      animal(PEPPER, "Sample Pepper", OWNER); animal(TUFF, "Sample Tuff", OWNER);
      if (mode !== "empty") {
        t.horse_shares.push({ animal_id: PEPPER, user_id: userId, role: "vet", can_see_health: true, can_see_money: false, can_edit: true, granted_by: OWNER, expires_at: null, revoked_at: null },
          { animal_id: TUFF, user_id: userId, role: "vet", can_see_health: true, can_see_money: false, can_edit: false, granted_by: OWNER, expires_at: null, revoked_at: null });
        t.providers.push({ id: PRO, created_by: OWNER, kind: "vet", name: "Sample Vet", member_user_id: userId });
        t.provider_horses.push({ provider_id: PRO, animal_id: PEPPER });
        rec(PEPPER, userId, 3, "Exam: dental check", "vet_visit", { givenBy: "Sample Rider", findings: "Sharp points on the upper cheek teeth.", visit: "exam" });
        rec(PEPPER, OWNER, 20, "Vet visit", "vet_visit", { givenBy: "Dr. Other", findings: "Spring shots." });
      }
      profile(PRACTICE, "Sample Equine Vets", "business", userId);
      member(userId, "Sample R.", "owner", true);
    }
    if (as === "owner") {
      animal(PEPPER, "Sample Pepper", userId);
      profile(PRACTICE, "Sample Equine Vets", "business", VET);
      t.horse_shares.push({ animal_id: PEPPER, user_id: VET, role: "vet", can_see_health: true, can_see_money: false, can_edit: true, granted_by: userId, expires_at: null, revoked_at: null });
      const r = rec(PEPPER, VET, 2, "Exam: lameness work-up", "vet_visit", { givenBy: "Dr. Sample Vet", findings: "Sound at the trot on both leads. Recheck in two weeks.", visit: "exam" });
      invoice(PRACTICE, userId, "sent", [["Exam: lameness work-up (recent)", 8500, PEPPER, "care", r]]);
    }
    if (as === "barn" || as === "client") {
      profile(BARN, "Sample Barn", "farm", as === "barn" ? userId : OWNER);
      animal(RIO, "Sample Rio", as === "barn" ? CLIENT : userId);
    }
    if (as === "barn") {
      member(userId, "Sample R.", "owner", true); member(CLIENT, "Sample C.", "client");
      t.board_plans.push({ id: randomUUID(), barn_id: BARN, animal_id: RIO, client_user_id: CLIENT, description: "Monthly board", monthly_cents: 65000, starts_on: addDays(TODAY, -90), ends_on: null, created_by: userId, created_at: new Date().toISOString() });
      if (mode !== "empty") t.expenses.push({ id: randomUUID(), created_by: userId, barn_id: BARN, animal_id: RIO, kind: "farrier", amount_cents: 5000, spent_on: TODAY, vendor: "Sample Farrier", billable_to_client: true, care_record_id: null, created_at: new Date().toISOString() });
      invoice(BARN, CLIENT, "paid", [["Monthly board - Sample Rio - last month", 65000, RIO, "board", null]], { paid_on: addDays(TODAY, -20), due_on: addDays(TODAY, -25) });
    }
    if (as === "client") {
      invoice(BARN, userId, "sent", [["Monthly board - Sample Rio", 65000, RIO, "board", null], ["Farrier - Sample Farrier - Sample Rio", 5000, RIO, "expense", null]]);
      invoice(BARN, userId, "paid", [["Monthly board - Sample Rio - last month", 65000, RIO, "board", null]], { paid_on: addDays(TODAY, -20), due_on: addDays(TODAY, -25) });
      invoice(BARN, userId, "draft", [["Not yet", 100, RIO, "other", null]]);
    }
  }
  seed();

  const careHorses = () => {
    if (as === "vet") return t.horse_shares.map((s) => { const a = t.animals.find((x) => x.id === s.animal_id); return { animal_id: a.id, name: a.name, barn_name: null, owner_id: a.owner_id, is_mine: false, barn_id: null, barn_label: null, access: s.can_edit ? "edit" : "view" }; });
    return t.animals.map((a) => ({ animal_id: a.id, name: a.name, barn_name: null, owner_id: a.owner_id, is_mine: a.owner_id === userId, barn_id: null, barn_label: null, access: a.owner_id === userId ? "owner" : "view" }));
  };
  const onTeam = (u) => team.some((m) => m.user_id === u);
  const invoiceTotal = (id) => t.invoice_lines.filter((l) => l.invoice_id === id).reduce((n, l) => n + Number(l.amount_cents), 0);
  const paidOn = (id) => t.invoice_payments.filter((p) => p.invoice_id === id).reduce((n, p) => n + p.amount_cents, 0);
  const pay = (i, cents, how, ref = null) => t.invoice_payments.push({ id: randomUUID(), invoice_id: i.id, amount_cents: cents, paid_on: TODAY, paid_how: how, created_by: null, card_ref: ref });
  const seeInvoice = (i) => as === "client" || as === "owner" ? i.client_user_id === userId && i.status !== "draft" : true;

  function rpc(name, b) {
    switch (name) {
      case "my_care_horses": return careHorses();
      case "my_barns": {
        if (as === "vet") return [{ barn_id: PRACTICE, name: "Sample Equine Vets", slug: "sample-equine-vets", my_role: "owner", acts_for_owner: true, can_see_health: true, can_see_money: true, can_edit: true }];
        if (as === "barn") return [{ barn_id: BARN, name: "Sample Barn", slug: "sample-barn", my_role: "owner", acts_for_owner: true, can_see_health: true, can_see_money: true, can_edit: true }];
        if (as === "client") return [{ barn_id: BARN, name: "Sample Barn", slug: "sample-barn", my_role: "client", acts_for_owner: false, can_see_health: false, can_see_money: false, can_edit: false }];
        return [];
      }
      case "barn_team": return team;
      case "calendar_range": case "money_report": case "care_report": return [];
      case "care_record_add": {
        const id = randomUUID();
        const a = t.animals.find((x) => x.id === b.p_animal);
        const share = t.horse_shares.find((s) => s.animal_id === b.p_animal && s.user_id === userId);
        if (!a || (a.owner_id !== userId && !(share && share.can_edit))) return { __error: "new row violates row-level security policy for table \"care_records\"" };
        t.care_records.push({ id, animal_id: b.p_animal, area_code: b.p_area, kind: b.p_kind, occurred_on: b.p_occurred_on, title: b.p_title, details: b.p_details ?? {}, provider_id: b.p_provider ?? null, next_due_on: b.p_next_due_on ?? null, created_by: userId, created_at: new Date().toISOString() });
        return { record_id: id, event_id: null, duplicate: false };
      }
      case "care_invite_create": {
        if (b.p_barn !== PRACTICE) return { __error: "HG_NOT_ALLOWED: only the barn owner or a manager can invite" };
        const code = `w2dInvite${randomUUID().replace(/-/g, "").slice(0, 12)}`;
        invites.set(code, { role: b.p_role, email: b.p_email });
        return [{ id: randomUUID(), code, expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }];
      }
      case "board_billing_run": {
        if (as !== "barn") return { __error: "HG_NOT_ALLOWED: billing needs money access" };
        const start = String(b.p_month).slice(0, 8) + "01";
        const live = t.client_invoices.find((i) => i.barn_id === BARN && i.client_user_id === CLIENT && i.period_start === start && i.status !== "void" && i.status !== "paid");
        if (live && live.status !== "draft") return 0;
        const inv = live ?? (() => { const id = randomUUID(); const i = { id, kind: "invoice", barn_id: BARN, client_user_id: CLIENT, number: null, period_start: start, period_end: addDays(start, 29), status: "draft", issued_on: null, due_on: addDays(TODAY, Number(b.p_due_days ?? 15)), paid_on: null, notes: null, created_by: userId, created_at: new Date().toISOString() }; t.client_invoices.push(i); return i; })();
        for (const p of t.board_plans) {
          if (t.invoice_lines.some((l) => l.invoice_id === inv.id && l.animal_id === p.animal_id && l.source_kind === "board")) continue;
          seed.line(inv.id, `${p.description} - Sample Rio - ${start.slice(0, 7)}`, Number(p.monthly_cents), p.animal_id, "board");
        }
        for (const e of t.expenses.filter((x) => x.barn_id === BARN && x.billable_to_client)) {
          if (t.invoice_lines.some((l) => l.expense_id === e.id)) continue;
          seed.line(inv.id, `Farrier - ${e.vendor} - Sample Rio (${e.spent_on})`, Number(e.amount_cents), e.animal_id, "expense");
          t.invoice_lines.at(-1).expense_id = e.id;
        }
        return 1;
      }
      case "invoice_send": {
        const i = t.client_invoices.find((x) => x.id === b.p_invoice);
        if (!i) return { __error: "HG_NOT_ALLOWED: sending invoices needs money access" };
        if (i.status !== "draft") return { __error: "HG_NOT_DRAFT: this invoice was already sent" };
        Object.assign(i, { status: "sent", issued_on: TODAY, due_on: b.p_due_on ?? i.due_on ?? addDays(TODAY, 15), number: i.number ?? `${TODAY.slice(0, 4)}${TODAY.slice(5, 7)}-${i.id.slice(0, 6).toUpperCase()}` });
        return randomUUID();
      }
      case "invoice_mark_paid": {
        const i = t.client_invoices.find((x) => x.id === b.p_invoice);
        if (!i) return { __error: "HG_NOT_ALLOWED: needs money access" };
        pay(i, invoiceTotal(i.id) - paidOn(i.id), "other");
        Object.assign(i, { status: "paid", paid_on: b.p_paid_on ?? TODAY });
        return null;
      }
      case "invoice_pay_notes": return [];
      // The same answers as the database function: one row per checkout, "paid" when it was the amount owed.
      case "invoice_card_paid": {
        const i = t.client_invoices.find((x) => x.id === b.p_invoice);
        if (!i) return { __error: "HG_NOT_FOUND: that invoice is gone" };
        if (t.invoice_payments.some((p) => p.card_ref === b.p_ref)) return "duplicate";
        const owed = ["sent", "overdue"].includes(i.status) ? invoiceTotal(i.id) - paidOn(i.id) : 0;
        pay(i, b.p_cents, "card", b.p_ref);
        if (owed > 0 && b.p_cents >= owed) Object.assign(i, { status: "paid", paid_on: b.p_paid_on });
        return b.p_cents === owed ? "paid" : b.p_cents > owed ? "over" : "part";
      }
    }
    return undefined;
  }

  // ---- Stripe look-alike -------------------------------------------------------------------------------
  const eventFor = (s, id = `evt_${randomUUID().replace(/-/g, "").slice(0, 24)}`) => {
    const ev = { id, type: "checkout.session.completed", livemode: false, created: Math.floor(Date.now() / 1000), data: { object: { ...s } } };
    events.set(id, ev);
    return ev;
  };
  async function deliver(ev) {
    const raw = JSON.stringify(ev);
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET ?? "").update(`${ts}.${raw}`, "utf8").digest("hex");
    const r = await fetch(`${APP()}/api/stripe/webhook`, { method: "POST", headers: { "content-type": "application/json", "stripe-signature": `t=${ts},v1=${sig}` }, body: raw });
    return { status: r.status, body: await r.json().catch(() => null) };
  }
  const html = (res, code, s, headers = {}) => { res.writeHead(code, { "Content-Type": "text/html; charset=utf-8", ...headers }); res.end(s); };

  const route = function route(req, res, url, body, send, raw) {
    if (url.pathname === "/__w2d") {
      on = true; as = url.searchParams.get("as") ?? as; mode = url.searchParams.get("mode") ?? "normal";
      if (url.searchParams.get("accept") === "1") {
        if (!onTeam(OWNER)) team.push({ member_id: randomUUID(), user_id: OWNER, display_name: "Sample O.", role: "client", can_see_health: false, can_see_money: false, can_edit: false, all_horses: false, horse_ids: [], acts_for_owner: false, accepted_at: new Date().toISOString() });
        accepted = true;
        return send(res, 200, { accepted }), true;
      }
      if (url.searchParams.get("reset") !== "0") seed();
      return send(res, 200, { as, mode }), true;
    }
    if (url.pathname.startsWith("/__stripe/")) {
      const p = url.pathname.slice("/__stripe".length);
      if (p === "/v1/checkout/sessions" && req.method === "POST") {
        const f = new URLSearchParams(raw ?? "");
        let total = 0;
        for (let i = 0; f.has(`line_items[${i}][quantity]`); i++) total += Number(f.get(`line_items[${i}][quantity]`)) * Number(f.get(`line_items[${i}][price_data][unit_amount]`));
        if (f.get("mode") !== "payment" || !(total > 0)) return send(res, 400, { error: { message: "bad session" } }), true;
        const id = `cs_test_${randomUUID().replace(/-/g, "").slice(0, 24)}`;
        const metadata = Object.fromEntries([...f.entries()].filter(([k]) => /^metadata\[/.test(k)).map(([k, v]) => [k.slice(9, -1), v]));
        sessions.set(id, { id, object: "checkout.session", mode: "payment", livemode: false, payment_status: "unpaid", status: "open", amount_total: total, currency: "usd", metadata, client_reference_id: f.get("client_reference_id"), success_url: f.get("success_url"), cancel_url: f.get("cancel_url"), url: `${SELF}/__stripe/pay/${id}` });
        return send(res, 200, sessions.get(id)), true;
      }
      const ev = /^\/v1\/events\/(evt_[A-Za-z0-9]+)$/.exec(p);
      if (ev) return events.has(ev[1]) ? send(res, 200, events.get(ev[1])) : send(res, 404, { error: { message: "no such event" } }), true;
      const pay = /^\/pay\/(cs_test_[a-z0-9]+)$/.exec(p);
      if (pay && sessions.has(pay[1])) {
        const s = sessions.get(pay[1]);
        return html(res, 200, `<!doctype html><html lang="en"><title>Test checkout</title><body style="font-family:sans-serif;max-width:30rem;margin:3rem auto"><h1>Test checkout</h1><p>Sample Stripe test page (a stand-in). Amount: <strong id="amt">$${(s.amount_total / 100).toFixed(2)}</strong></p><p>Card 4242 4242 4242 4242</p><form action="/__stripe/complete/${s.id}" method="get"><button type="submit">Pay $${(s.amount_total / 100).toFixed(2)}</button></form><p><a href="${s.cancel_url}">Back</a></p></body>`), true;
      }
      const done = /^\/complete\/(cs_test_[a-z0-9]+)$/.exec(p);
      if (done && sessions.has(done[1])) {
        const s = sessions.get(done[1]);
        s.payment_status = "paid"; s.status = "complete";
        deliver(eventFor(s)).then(() => { res.writeHead(302, { Location: s.success_url }); res.end(); }, () => { res.writeHead(302, { Location: s.success_url }); res.end(); });
        return true;
      }
      if (p === "/deliver") {
        const s = sessions.get(url.searchParams.get("session"));
        if (!s) return send(res, 404, { error: "no such session" }), true;
        const over = { ...s, payment_status: url.searchParams.get("status") ?? "paid" };
        if (url.searchParams.get("amount")) over.amount_total = Number(url.searchParams.get("amount"));
        const evId = url.searchParams.get("event") ?? undefined;
        const ev2 = evId && events.has(evId) ? events.get(evId) : eventFor(over, evId);
        const times = Math.min(5, Number(url.searchParams.get("times") ?? 1));
        (async () => { const out = []; for (let i = 0; i < times; i++) out.push(await deliver(ev2)); send(res, 200, { event: ev2.id, out }); })();
        return true;
      }
      if (p === "/sessions") return send(res, 200, [...sessions.values()]), true;
      return send(res, 404, { error: { message: "unknown stripe stand-in route" } }), true;
    }
    if (!on) return false;
    const rpcName = url.pathname.startsWith("/rest/v1/rpc/") ? url.pathname.slice("/rest/v1/rpc/".length) : null;
    const table = url.pathname.startsWith("/rest/v1/") && !rpcName ? url.pathname.slice("/rest/v1/".length) : null;
    if (!((rpcName && RPCS.includes(rpcName)) || (table && TABLES.includes(table)))) return false;
    if (mode === "fail" && table !== "animals" && rpcName !== "my_care_horses") return send(res, 500, { code: "XX000", message: "sample failure" }), true;
    if (rpcName) {
      const out = rpc(rpcName, body);
      if (out && typeof out === "object" && !Array.isArray(out) && "__error" in out) return send(res, 400, { message: out.__error }), true;
      return send(res, 200, out ?? null), true;
    }
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    const reply = (code, rows) => send(res, code, single ? rows[0] ?? null : rows);
    if (req.method === "GET") {
      let rows = query(t[table], url.searchParams);
      if (table === "client_invoices") rows = rows.filter(seeInvoice).map((i) => ({ ...i, invoice_lines: t.invoice_lines.filter((l) => l.invoice_id === i.id), invoice_payments: t.invoice_payments.filter((p) => p.invoice_id === i.id) }));
      if (table === "invoice_lines") rows = rows.filter((l) => seeInvoice(t.client_invoices.find((i) => i.id === l.invoice_id) ?? {}));
      return reply(200, rows), true;
    }
    if (req.method === "POST") {
      const now = new Date().toISOString();
      const added = (Array.isArray(body) ? body : [body]).map((r) => ({ id: randomUUID(), created_at: now, created_by: userId, ...r }));
      if (table === "client_invoices") {
        for (const r of added) {
          if (!onTeam(r.client_user_id)) return send(res, 400, { code: "22023", message: "HG_NOT_ON_TEAM: invite the client to the barn first" }), true;
          if (![BARN, PRACTICE].includes(r.barn_id) || (r.barn_id === BARN && as !== "barn") || (r.barn_id === PRACTICE && as !== "vet")) return send(res, 403, { code: "42501", message: "new row violates row-level security policy for table \"client_invoices\"" }), true;
          Object.assign(r, { kind: r.kind ?? "invoice", status: "draft", number: null, issued_on: null, paid_on: null, updated_at: now });
        }
      }
      if (table === "invoice_lines") for (const r of added) { r.qty = r.qty ?? 1; r.amount_cents = Math.round(Number(r.qty) * Number(r.unit_cents)); }
      if (table === "board_plans" && added.some((r) => !onTeam(r.client_user_id))) return send(res, 400, { code: "22023", message: "HG_NOT_ON_TEAM: invite the client to the barn first" }), true;
      t[table].push(...added);
      return reply(201, added), true;
    }
    if (req.method === "PATCH") { const hit = query(t[table], url.searchParams); hit.forEach((r) => Object.assign(r, body)); return reply(200, hit), true; }
    if (req.method === "DELETE") {
      const hit = new Set(query(t[table], url.searchParams));
      t[table] = t[table].filter((r) => !hit.has(r));
      if (table === "client_invoices") t.invoice_lines = t.invoice_lines.filter((l) => t.client_invoices.some((i) => i.id === l.invoice_id));
      return send(res, 204), true;
    }
    return false;
  };
  route.off = () => { on = false; };
  return route;
}
