// HorseGPT database Monte Carlo on a LOCAL COPY built from repo migrations (never live).
// Usage: node mc.mjs <db> <members> <mode: whole|area:<name>> <seed>
import pg from "pg";
import { writeFileSync, appendFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

const [DB = "audit", N = "10000", MODE = "whole", SEED = "20261216"] = process.argv.slice(2);
const pool = new pg.Pool({ host: "/tmp", port: 55432, user: "postgres", database: DB, max: 8 });
let s = Number(SEED);
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const out = `/home/claude/pgaudit/mc_${DB}_${MODE.replace(":", "_")}.json`;

const stats = { mode: MODE, db: DB, journeys: {}, errors: {}, slow: [], leaks: [], money: [], places: [], broken: [], notes: [] };
const J = (name, ok, err) => {
  const j = (stats.journeys[name] ||= { ok: 0, fail: 0 });
  ok ? j.ok++ : j.fail++;
  if (!ok) { const k = `${name}: ${String(err).slice(0, 160)}`; stats.errors[k] = (stats.errors[k] || 0) + 1; }
};

// run fn as a signed-in member (authenticated role + JWT sub), timed
async function as(uid, fn, label = "q") {
  const c = await pool.connect();
  const t0 = performance.now();
  try {
    await c.query("begin");
    if (uid === "anon") await c.query("set local role anon");
    else if (uid) { await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid, role: "authenticated" })]); await c.query("set local role authenticated"); }
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; }
  finally {
    const ms = performance.now() - t0;
    if (ms > 500) stats.slow.push({ label, ms: Math.round(ms) });
    c.release();
  }
}
const svc = (fn, label) => as(null, fn, label); // postgres (stands in for the service key)

const PERSONAS = [["youth", 0.12], ["amateur", 0.25], ["pro", 0.1], ["trainer", 0.1], ["breeder", 0.08], ["producer", 0.05], ["vet", 0.04], ["farrier", 0.04], ["parent", 0.12], ["business", 0.1]];
function persona() { let r = rnd(), a = 0; for (const [p, w] of PERSONAS) { a += w; if (r < a) return p; } return "amateur"; }

const members = []; // {id, persona, minor}
const horses = []; // {id, owner}
const owners = new Map(); const live = () => members.filter((x) => !x.deleted);
const events = []; // {id, owner, classes:[]}

async function signup(inviter, p) {
  const email = `m${members.length}_${randomUUID().slice(0, 6)}@example.test`;
  let code;
  if (!inviter) {
    code = "FOUNDER" + randomUUID().slice(0, 8);
    await svc((c) => c.query("insert into horsegpt.invite_links(code, invitee_email_hash) values ($1, horsegpt.email_hash($2))", [code, email]));
  } else {
    code = await as(inviter.id, async (c) => (await c.query("select code from horsegpt.create_invite($1,'mc','copy')", [email])).rows[0].code, "create_invite");
  }
  const youth = p === "youth";
  const meta = { invite_code: code, first_name: "Test", last_name: p, residence_state: "TX", age_group: youth ? "13_17" : "18_plus" };
  if (youth) meta.birth_date = `${2026 - 13 - Math.floor(rnd() * 5)}-03-01`;
  const id = randomUUID();
  await svc((c) => c.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)", [id, email, meta]), "signup");
  const m = { id, persona: p, minor: youth, inviter: inviter?.id };
  members.push(m);
  return m;
}

async function addHorse(m) {
  const vis = pick(["private", "members", "team"]);
  const r = await as(m.id, (c) => c.query("insert into horsegpt.animals(owner_id,name,species,breed,sex,foal_year,visibility) values ($1,$2,'horse',$3,$4,$5,$6) returning id", [m.id, "Horse " + horses.length, pick(["AQHA", "APHA", "TB", "Arabian"]), pick(["mare", "gelding", "stallion"]), 2010 + Math.floor(rnd() * 14), vis]), "add_horse");
  const h = { id: r.rows[0].id, owner: m.id, vis };
  horses.push(h); owners.set(m.id, h);
  // private health record for the horse
  await as(m.id, (c) => c.query("insert into horsegpt.care_records(animal_id,area_code,kind,title,occurred_on,created_by) values ($1,'health','vet_visit','Coggins + private vet note',current_date,$2)", [h.id, m.id]), "care_record");
  return h;
}

async function upload(m) {
  const h = owners.get(m.id);
  await as(m.id, (c) => c.query("select horsegpt.upload_create($1,'image/jpeg',12345,$2,'photo.jpg',null,$3,'private',null,'mc')", [`${m.id}/${randomUUID()}.jpg`, createHash("sha256").update(randomUUID()).digest("hex"), h?.id ?? null]), "upload");
}

async function makeEvent(m) {
  const ev = await as(m.id, async (c) => {
    const e = (await c.query("insert into horsegpt.events(name,slug,kind,starts_on,ends_on,state,status,show_public,entries_open_at,entries_close_at) values ($1,$2,'show',current_date,current_date,'TX','published',true,now()-interval '1 day',now()+interval '1 day') returning id", ["Show " + events.length, "show-" + randomUUID().slice(0,8)])).rows[0].id;
    const cls = [];
    for (let k = 0; k < 3; k++) cls.push((await c.query("insert into horsegpt.classes(event_id,name,discipline,entry_fee_cents,office_fee_cents,added_money_cents,payback_pct,places_paid) values ($1,$2,'barrel racing',5000,500,20000,0.8,4) returning id", [e, "Open " + k])).rows[0].id);
    return { id: e, owner: m.id, classes: cls, entries: {} };
  }, "make_event");
  events.push(ev);
  return ev;
}

async function enter(m) {
  const ev = pick(events.filter((e) => !e.gone)); if (!ev) throw new Error("no events");
  const h = owners.get(m.id); if (!h) throw new Error("no horse");
  const cls = pick(ev.classes);
  const r = await as(m.id, (c) => c.query("insert into horsegpt.entries(event_id,class_id,rider_name,animal_id,horse_name) values ($1,$2,'Rider',$3,'H') returning id", [ev.id, cls, h.id]), "enter_show");
  (ev.entries[cls] ||= []).push({ entry: r.rows[0].id, rider: m.id, animal: h.id });
}

async function postResults(ev) {
  for (const cls of ev.classes) {
    const ents = ev.entries[cls] || []; if (!ents.length) continue;
        const shares = [0.4, 0.3, 0.2, 0.1];
    // random times, with a deliberate tie between 1st and 2nd 20% of the time
    const times = ents.map(() => 15 + Math.round(rnd() * 300) / 100);
    if (ents.length > 1 && rnd() < 0.2) times[1] = times[0];
    const order = ents.map((e, i) => ({ ...e, t: times[i] })).sort((a, b) => a.t - b.t);
    await as(ev.owner, async (c) => {
      for (const o of order) await c.query("select horsegpt.office_save_run($1,$2,$3,null,null,null,$4,'mc')", [o.entry, o.t, o.t.toFixed(2), randomUUID()]);
      const cp = (await c.query("select * from horsegpt.class_purse($1)", [cls])).rows[0];
      await c.query("insert into horsegpt.class_divisions(class_id,division,sort,purse_cents,payout_pcts) values ($1,'1D',1,$2,'{40,30,20,10}') on conflict (class_id,division) do update set purse_cents=excluded.purse_cents", [cls, cp.purse_cents]);
      await c.query("select horsegpt.class_finalize($1,true)", [cls]);
      ev.purse = Number(cp.purse_cents);
    }, "post_results");
    const expect = []; // independent check: place = 1 + number strictly faster; tied money split evenly
    order.forEach((o) => { const faster = order.filter((x) => x.t < o.t).length; const tied = order.filter((x) => x.t === o.t).length; const pot = shares.slice(faster, faster + tied).reduce((a, b) => a + b, 0); expect.push({ entry: o.entry, place: faster + 1, money: faster < 4 ? (ev.purse * pot) / tied : 0 }); });
    const got = (await svc((c) => c.query("select entry_id, place, money_cents from horsegpt.results where class_id=$1", [cls]))).rows;
    for (const e of expect) { const g = got.find((r) => r.entry_id === e.entry); if (!g) { stats.places.push({ cls, problem: "entry has no result row" }); continue; }
      if (g.place !== e.place) stats.places.push({ cls, problem: "wrong place", expected: e.place, got: g.place, tie: order.filter((x) => x.t === order.find((y) => y.entry === e.entry).t).length > 1 });
      if (Math.abs(Number(g.money_cents || 0) - e.money) > 1) stats.money.push({ cls, problem: "wrong money", expected: Math.round(e.money), got: Number(g.money_cents), tie: order.filter((x) => x.t === order.find((y) => y.entry === e.entry).t).length > 1 }); }
    const purse = ev.purse;
    // check what the app shows back
    const shown = await as(ev.owner, (c) => c.query("select place, money_cents from horsegpt.class_results($1)", [cls]), "class_results");
    const sum = shown.rows.reduce((a, r) => a + Number(r.money_cents || 0), 0);
    if (shown.rows.length !== order.length) stats.places.push({ cls, shown: shown.rows.length, entered: order.length });
    if (sum > purse) stats.money.push({ cls, problem: "paid more than purse", sum, purse });
    if (purse - sum > 4 && order.length >= 4) stats.money.push({ cls, problem: "rounding lost cents", lost: purse - sum });
  }
}

async function shareHorse(m) {
  const h = owners.get(m.id); if (!h) throw new Error("no horse");
  const other = pick(members.filter((x) => x.id !== m.id && !x.deleted));
  await as(m.id, (c) => c.query("insert into horsegpt.horse_shares(animal_id,user_id,role,can_see_health,can_see_money,can_edit,granted_by) values ($1,$2,'family',false,false,false,$3)", [h.id, other.id, m.id]), "share_horse");
  const seen = await as(other.id, (c) => c.query("select (select count(*) from horsegpt.animals where id=$1) a, (select count(*) from horsegpt.care_records where animal_id=$1) cr", [h.id]), "share_check");
  stats.shareSeen = (stats.shareSeen || 0) + 1;
  if (Number(seen.rows[0].a) !== 1) stats.broken.push({ flow: "share_horse", problem: "shared member cannot see the horse", horse: h.id });
  if (Number(seen.rows[0].cr) > 0) stats.leaks.push({ table: "care_records", problem: "shared viewer with can_see_health=false can read health records" });
}

async function pay(m) {
  const ext = "in_" + randomUUID().slice(0, 12);
  const ok = await svc((c) => c.query("select horsegpt.service_emit_billing_event('paid',$1,$2,800,'usd',now(),'{}'::jsonb) ok", [ext, m.id]), "pay");
  const ev = await svc((c) => c.query("select payload from horsegpt.outbound_events where payload::text like $1", [`%${ext}%`]), "pay_check");
  if (!ok.rows[0].ok && m.inviter) stats.money.push({ problem: "paid sale emitted no affiliate event", persona: m.persona });
  if (ev.rows[0] && m.inviter && ev.rows[0].payload.inviter_yalls_id !== m.inviter) stats.money.push({ problem: "sale credited to wrong inviter" });
  if (rnd() < 0.05) await svc((c) => c.query("select horsegpt.service_emit_billing_event('refund',$1,$2,800,'usd',now(),'{}'::jsonb)", ["re" + ext, m.id]), "refund");
}

async function deleteAccount(m) {
  const before = (await svc((c) => c.query("select count(*) n from horsegpt.results r join horsegpt.events e on e.id=r.event_id where e.owner_id=$1 and exists (select 1 from horsegpt.entries en where en.id=r.entry_id and en.entrant_id<>$1)", [m.id]))).rows[0].n;
  await svc((c) => c.query("delete from auth.users where id=$1", [m.id]), "delete_account");
  m.deleted = true;
  if (Number(before) > 0) stats.money.push({ problem: "producer deleted account: other riders' results and money deleted with the show", results_lost: Number(before) });
  for (const ev of events) if (ev.owner === m.id) ev.gone = true;
}

const JOURNEYS = {
  invite: async () => { const m = pick(members.filter((x) => !x.deleted)); await signup(m, persona()); },
  add_horse: async () => addHorse(pick(members.filter((x) => !x.deleted))),
  upload: async () => upload(pick(members.filter((x) => !x.deleted))),
  make_event: async () => makeEvent(pick(members.filter((x) => !x.deleted && x.persona === "producer" && events.some((e) => e.owner === x.id))) || members[0]),
  enter_show: async () => enter(pick(members.filter((x) => !x.deleted && owners.has(x.id)))),
  share_horse: async () => shareHorse(pick(members.filter((x) => !x.deleted && owners.has(x.id)))),
  pay: async () => pay(pick(members.filter((x) => !x.deleted))),
  guardian_child: async () => { const p = pick(members.filter((x) => !x.deleted && x.persona === "parent")); await as(p.id, (c) => c.query("select * from horsegpt.guardian_add_child('Kid','Rider',(current_date - interval '9 years')::date,'v1')"), "guardian_add_child"); },
  post_results: async () => { const ev = pick(events.filter((e) => !e.gone && !e.posted && Object.keys(e.entries).length)); if (!ev) throw new Error("no event ready"); ev.posted = true; await postResults(ev); },
  delete_account: async () => deleteAccount(pick(members.filter((x) => !x.deleted && x !== members[0]))),
};

async function run(name) { try { await JOURNEYS[name](); J(name, true); } catch (e) { J(name, false, e.message); } }

const t0 = Date.now();
// seed: founder + members (sign up through invites)
const founder = await signup(null, "pro");
const target = Number(N);
while (members.length < target) {
  const inv = pick(members);
  try { await signup(inv, persona()); J("signup", true); } catch (e) { J("signup", false, e.message); members.length < 2 && (await signup(null, "pro")); }
}
stats.notes.push(`seeded ${members.length} members in ${Math.round((Date.now() - t0) / 1000)}s`);
for (const m of members) if (rnd() < 0.6) await run("add_horse").catch(() => {});
for (const m of members.filter((x) => x.persona === "producer").slice(0, 120)) { await svc((c) => c.query("insert into horsegpt.producer_applications(user_id,org_name,status,reviewed_at) values ($1,'MC Shows','approved',now())", [m.id])).catch((e) => stats.notes.push("producer approve: " + e.message.slice(0, 90))); try { await makeEvent(m); J("make_event", true); } catch (e) { J("make_event", false, e.message); } }

const weights = MODE === "whole"
  ? { invite: 2, add_horse: 2, upload: 3, enter_show: 5, share_horse: 2, pay: 3, guardian_child: 1, post_results: 0.4, delete_account: 0.3 }
  : Object.fromEntries(MODE.split(":")[1].split("+").map((k) => [k, 1]));
const names = Object.keys(weights); const total = names.reduce((a, k) => a + weights[k], 0);
const JN = MODE === "whole" ? 4000 : 500;
const batch = [];
for (let i = 0; i < JN; i++) {
  let r = rnd() * total, k = names[0]; for (const n of names) { r -= weights[n]; if (r < 0) { k = n; break; } }
  batch.push(run(k));
  if (batch.length >= 8) { await Promise.all(batch); batch.length = 0; }
}
await Promise.all(batch);
for (const ev of events.filter((e) => !e.gone && !e.posted)) { try { await postResults(ev); J("results_money", true); } catch (e) { J("results_money", false, e.message); } }

// LEAK SCAN: as random members, count other members' rows they can read in every horsegpt table
const tbls = (await svc((c) => c.query(`select c.table_name, string_agg(c.column_name, ',') cols from information_schema.columns c where c.table_schema='horsegpt' and c.column_name in ('owner_id','user_id','account_id','created_by','author_id','entrant_id','follower','member_id','sender_id','buyer_id','seller_id') group by 1`))).rows;
const sample = members.filter((x) => !x.deleted).slice(1).sort(() => rnd() - 0.5).slice(0, 60);
const leakAgg = {};
for (const m of [...sample, { id: "anon", persona: "anon" }]) {
  for (const t of tbls) {
    const col = t.cols.split(",")[0];
    try {
      const r = await as(m.id, (c) => c.query(`select count(*) n, count(*) filter (where ${["visibility"].length && "true"}) from horsegpt.${t.table_name} where ${col} is distinct from $1::uuid`, [m.id === "anon" ? null : m.id]), "leak:" + t.table_name);
      const n = Number(r.rows[0].n);
      if (n > 0) { const a = (leakAgg[t.table_name] ||= { col, readers: 0, max: 0, anon: 0 }); m.id === "anon" ? (a.anon = n) : (a.readers++, (a.max = Math.max(a.max, n))); }
    } catch (e) { /* permission denied = locked, fine */ }
  }
}
stats.visible_other_rows = leakAgg;
// teens in 18+ spaces, private horses / uploads visible to strangers
const teen = members.find((x) => x.minor && !x.deleted);
const adult = members.find((x) => !x.minor && !x.deleted && x !== members[0]);
if (teen) {
  try { await as(teen.id, (c) => c.query("select horsegpt.meet_set(true,'hi','{friends}','barrels','TX')"), "teen_meet"); stats.leaks.push({ table: "meet_profiles", problem: "13-17 member could create an 18+ Meet profile" }); } catch (e) { stats.notes.push("teen blocked from Meet: " + e.message.slice(0, 80)); }
}
const priv = await as(adult.id, (c) => c.query("select (select count(*) from horsegpt.animals where visibility='private' and owner_id<>$1) a, (select count(*) from horsegpt.uploads where visibility='private' and owner_id<>$1) u, (select count(*) from horsegpt.care_records cr join horsegpt.animals an on an.id=cr.animal_id where an.owner_id<>$1) cr", [adult.id]), "priv_check");
const pr = priv.rows[0];
if (Number(pr.a) > 0) stats.leaks.push({ table: "animals", problem: `stranger reads ${pr.a} private horses` });
if (Number(pr.u) > 0) stats.leaks.push({ table: "uploads", problem: `stranger reads ${pr.u} private uploads` });
if (Number(pr.cr) > 0) stats.leaks.push({ table: "care_records", problem: `stranger reads ${pr.cr} other members' care records` });

// ORPHANS after account deletion
const orph = await svc((c) => c.query(`select
 (select count(*) from horsegpt.entries e where e.entrant_id is not null and not exists (select 1 from auth.users u where u.id=e.entrant_id)) entries_orphan,
 (select count(*) from horsegpt.results r join horsegpt.entries e on e.id=r.entry_id where e.id is null) results_orphan,
 (select count(*) from horsegpt.accounts a where a.invited_by is not null and not exists (select 1 from auth.users u where u.id=a.invited_by)) inviter_gone,
 (select count(*) from horsegpt.events e where not exists (select 1 from auth.users u where u.id=e.owner_id)) events_no_owner,
 (select count(*) from horsegpt.results r where r.entry_id is null) results_lost_entry`), "orphans");
stats.orphans = orph.rows[0];

// SPEED: area reads at full size
const speed = {};
async function timeIt(label, uid, sql, args) { const t = performance.now(); try { await as(uid, (c) => c.query(sql, args), label); speed[label] = Math.round(performance.now() - t); } catch (e) { speed[label] = "ERR " + e.message.slice(0, 80); } }
await timeIt("invite_downline(founder, depth 10)", founder.id, "select count(*) from horsegpt.invite_downline($1,10)", [founder.id]);
await timeIt("my_invites", founder.id, "select count(*) from horsegpt.my_invites()", []);
if (events[0]) await timeIt("class_results", events[0].owner, "select count(*) from horsegpt.class_results($1)", [events[0].classes[0]]);
if (horses[0]) await timeIt("public_horse_results", adult.id, "select count(*) from horsegpt.public_horse_results($1)", [horses[0].id]);
await timeIt("animals list as member", adult.id, "select count(*) from horsegpt.animals", []);
await timeIt("results list as member", adult.id, "select count(*) from horsegpt.results", []);
await timeIt("feed posts as member", adult.id, "select count(*) from horsegpt.posts", []);
stats.speed = speed;
stats.counts = (await svc((c) => c.query("select (select count(*) from horsegpt.accounts) accounts,(select count(*) from horsegpt.animals) animals,(select count(*) from horsegpt.entries) entries,(select count(*) from horsegpt.results) results,(select count(*) from horsegpt.outbound_events) outbound_events,(select count(*) from horsegpt.uploads) uploads"))).rows[0];
stats.personas = members.reduce((a, m) => ((a[m.persona] = (a[m.persona] || 0) + 1), a), {});
stats.seconds = Math.round((Date.now() - t0) / 1000);
writeFileSync(out, JSON.stringify(stats, null, 1));
console.log(JSON.stringify({ journeys: stats.journeys, errors: stats.errors, leaks: stats.leaks, money: stats.money.slice(0, 5), moneyN: stats.money.length, places: stats.places.length, broken: stats.broken.slice(0, 3), orphans: stats.orphans, speed, slowN: stats.slow.length, slowTop: stats.slow.sort((a, b) => b.ms - a.ms).slice(0, 5), notes: stats.notes, counts: stats.counts, seconds: stats.seconds }, null, 1));
await pool.end();
