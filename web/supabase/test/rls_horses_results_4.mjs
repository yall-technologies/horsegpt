// Row-level security and RPC tests for 20261216120000_horsegpt_horses_results.sql, run AS the signed-in role
// ("authenticated" with a JWT subject), as "anon", and as "service_role" for the server-only functions.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horses_results_4.mjs
// Part 4 of 4.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { q, one, n, expect, member, admin, producer, horse, riderPage, event, enter } from "./harness/horses_results-helpers.mjs";

await check("results privacy: youth rider page privacy, entry terms with rider opt-in, suppressions, blocked producer", async () => {
  const p = await producer(), parent = await member(), m = await member(), boss = await admin();
  const ev = await event(p);
  const kidPriv = await riderPage(parent, { minor: true, visibility: "private" });
  const kidOpen = await riderPage(parent, { minor: true, visibility: "members" });
  const e1 = await enter(parent, ev, { rider: kidPriv, riderName: "J. D." });
  const e2 = await enter(parent, ev, { rider: kidOpen, riderName: "K. L." });
  const e3 = await enter(await member(), ev, { riderName: "Adult Rider" });
  await as("authenticated", p);
  for (const [e, t] of [[e1, 15.1], [e2, 15.2], [e3, 15.3]]) await db.query(`select horsegpt.office_save_run($1, $2::numeric)`, [e, t]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", m);
  let names = (await q(`select rider_name from horsegpt.results where class_id = $1 order by time_seconds`, [ev.cls])).map((r) => r.rider_name);
  expect(names.join(",") === "K. L.,Adult Rider", "private youth page result visible: " + names);
  const board = await q(`select rider_name from horsegpt.live_class_board($1) where slot = 'result'`, [ev.cls]);
  expect(board.some((r) => r.rider_name === "Rider") && !board.some((r) => r.rider_name === "J. D."), "live board shows a private youth name");
  await as("authenticated", parent);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 3, "parent cannot see child's results");
  // entry terms do not cover publishing: only opted-in riders show
  await as("authenticated", p);
  await db.query(`update horsegpt.events set terms_cover_publishing = false where id = $1`, [ev.event]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 0, "results show without publishing terms");
  await as("authenticated", parent);
  const rid = (await one(`select id from horsegpt.results where rider_profile_id = $1`, [kidOpen])).id;
  await as("authenticated", m);
  await mustFail(`select horsegpt.result_opt_in($1, true)`, [rid], /HG_NOT_ALLOWED/);
  await as("authenticated", parent);
  await db.query(`select horsegpt.result_opt_in($1, true)`, [rid]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 1, "opt-in did not show the run");
  await as("authenticated", boss);
  await db.query(`insert into horsegpt.suppressions (target_kind, value) values ('rider_profile', $1)`, [kidOpen]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [ev.cls]) === 0, "suppressed rider still shows");
});
await check("app runs: Only me when picked, shared to the barn team or members, verified by the show office, never self-verified", async () => {
  const p = await producer(), a = await member(), t = await member(), m = await member();
  const ev = await event(p);
  const h = await horse(a);
  await as("authenticated", a);
  const tie = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [h, t])).id;
  await mustFail(`insert into horsegpt.app_runs (run_on, verification) values (current_date, 'verified')`, [], /permission denied/);
  await mustFail(`insert into horsegpt.app_runs (run_on, proof_path) values (current_date, $1)`, [`${m}/sheet.jpg`], /app_runs_proof_own_folder/);
  // Runs start Public now (StatBook, Kinnon Dec 19; rls_results_1 proves the default); this one is picked Only me.
  const r1 = (await one(`insert into horsegpt.app_runs (animal_id, event_id, event_name, run_on, time_seconds, time_text, place, money_cents, entry_fee_cents, proof_path, visibility)
     values ($1, $2, 'Winter Jackpot', '2026-11-01', 15.333, '15.333', 1, 25000, 5000, $3, 'private') returning id`, [h, ev.event, `${a}/sheet.jpg`])).id;
  const r2 = (await one(`insert into horsegpt.app_runs (animal_id, event_name, run_on, time_seconds, money_cents, visibility, source, report_date)
     values ($1, 'Equi-Stat report', '2025-06-01', 14.9, 100000, 'team', 'report_equistat', '2026-10-01') returning id`, [h])).id;
  await as("authenticated", t);
  await db.query(`select horsegpt.tie_respond($1, true)`, [tie]);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 1, "barn team should see only the team run");
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 0, "member sees private runs");
  await as("authenticated", a);
  await db.query(`update horsegpt.app_runs set visibility = 'members' where id = $1`, [r1]);
  await mustFail(`update horsegpt.app_runs set verification = 'verified' where id = $1`, [r1], /permission denied/);
  await db.query(`select horsegpt.app_run_request_verify($1)`, [r1]);
  await mustFail(`select horsegpt.app_run_verify($1, true)`, [r1], /HG_NOT_ALLOWED/);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.app_runs`) === 1, "shared run not visible to members");
  await mustFail(`select horsegpt.app_run_verify($1, true)`, [r1], /HG_NOT_ALLOWED/);
  const d = await db.query(`delete from horsegpt.app_runs`);
  expect(d.rowCount === 0, "member deleted someone's run");
  await as("authenticated", p);
  await db.query(`select horsegpt.app_run_verify($1, true)`, [r1]);
  await as("authenticated", a);
  expect((await one(`select verification from horsegpt.app_runs where id = $1`, [r1])).verification === "verified", "not verified");
  void r2;
});
await check("rider claims ('these are all me'): claimer owns the page; admin approves; rows get the rider page", async () => {
  const p = await producer(), a = await member(), b = await member(), boss = await admin();
  const ev = await event(p);
  const e1 = await enter(await member(), ev, { riderName: "Pat Rider" });
  const e2 = await enter(await member(), ev, { riderName: "Pat Rider" });
  await as("authenticated", p);
  const ids = [];
  for (const e of [e1, e2]) ids.push((await one(`select horsegpt.office_save_run($1, 15.5) id`, [e])).id);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  const page = await riderPage(a, { name: "Pat Rider" });
  const bpage = await riderPage(b);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.rider_claims (rider_profile_id, result_ids) values ($1, $2)`, [bpage, ids], /row-level security/);
  await mustFail(`insert into horsegpt.rider_claims (rider_profile_id, result_ids, status) values ($1, $2, 'approved')`, [page, ids], /permission denied/);
  const c = (await one(`insert into horsegpt.rider_claims (rider_profile_id, result_ids, rider_name) values ($1, $2, 'Pat Rider') returning id`, [page, ids])).id;
  await mustFail(`select horsegpt.admin_decide_rider_claim($1, true)`, [c], /Only an admin/);
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.rider_claims`) === 0, "others see claims");
  await as("authenticated", boss);
  expect((await one(`select horsegpt.admin_decide_rider_claim($1, true) n`, [c])).n === 2, "claim did not tie rows");
  await as("authenticated", a);
  const rec = await q(`select * from horsegpt.competition_record(null, $1)`, [page]);
  expect(rec.some((r) => r.yr === null && r.runs === 2), "rider record missing totals row: " + JSON.stringify(rec));
});
await check("records, earnings, money lines, personal bests, leaderboards, registry earnings, AI results", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p, { starts_on: "2026-06-01" });
  const h = await horse(a, { name: "MORNING MESA" });
  await as("authenticated", a);
  await db.query(`insert into horsegpt.horse_links (animal_id, registry_horse_id, is_primary) values ($1, 'REG-HS', true)`, [h]);
  const e = await enter(a, ev, { animal: h, horseName: "MORNING MESA", riderName: "Pat" });
  const other = await enter(await member(), ev, { horseName: "Other", riderName: "Lee" });
  await as("authenticated", p);
  await db.query(`update horsegpt.entries set status = 'paid' where id = $1`, [e]);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{60,40}')`, [ev.cls]);
  const rid = (await one(`select horsegpt.office_save_run($1, 15.0) id`, [e])).id;
  await db.query(`select horsegpt.office_save_run($1, 15.2)`, [other]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", a);
  // Report rows picked Only me (runs start Public since StatBook; rls_results_1 covers the default).
  await db.query(`insert into horsegpt.app_runs (animal_id, event_name, run_on, time_seconds, money_cents, source, report_date, matched_result_id, visibility)
                  values ($1, 'Same run from report', '2026-06-01', 15.0, 60000, 'report_equistat', '2026-10-01', $2, 'private'),
                         ($1, 'Older report row', '2024-05-01', 14.8, 20000, 'report_equistat', '2026-10-01', null, 'private')`, [h, rid]);
  const earn = await q(`select * from horsegpt.earnings_summary($1)`, [h]);
  const ours = earn.find((r) => r.kind === "results"), rep = earn.find((r) => r.kind === "added_by_rider");
  expect(ours.money_cents === "60000" && ours.since === null || ours.money_cents === "60000", "our earnings wrong: " + JSON.stringify(earn));
  expect(rep.money_cents === "20000" && rep.runs === 1, "matched report row double-counted: " + JSON.stringify(rep));
  const lines = await q(`select * from horsegpt.money_lines($1)`, [h]);
  const net = lines.reduce((s, r) => s + Number(r.amount_cents), 0);
  expect(net === 60000 - 10000 + 20000, "net wrong: " + net + " " + JSON.stringify(lines));
  const pb = await q(`select * from horsegpt.personal_bests($1)`, [h]);
  expect(pb.some((r) => r.time_seconds === "14.800"), "personal best wrong: " + JSON.stringify(pb));
  const rec = await q(`select * from horsegpt.competition_record($1)`, [h]);
  expect(rec.some((r) => r.yr === 2026 && r.source === "horsegpt" && r.wins === 1), "record wrong");
  await as("authenticated", m);
  const lb = await q(`select * from horsegpt.leaderboard('horse', 'barrels', '1D', 2026)`);
  expect(lb[0].name === "MORNING MESA" && lb[0].rank === 1 && lb[0].money_cents === "60000", "leaderboard wrong: " + JSON.stringify(lb));
  const lr = await q(`select * from horsegpt.leaderboard('rider')`);
  expect(lr.length === 2, "rider leaderboard wrong");
  const reg = await q(`select * from horsegpt.earnings_by_registry_ids(array['REG-HS'])`);
  expect(reg.length === 1 && reg[0].money_cents === "60000", "registry earnings wrong");
  expect((await q(`select * from horsegpt.ai_results_search('morning')`)).length === 1, "AI search missed");
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set let_ai_use = false where id = $1`, [ev.cls]);
  await as("authenticated", m);
  expect((await q(`select * from horsegpt.ai_results_search('morning')`)).length === 0, "AI switch ignored");
  expect((await q(`select id from horsegpt.app_runs`)).length === 0, "member sees private report rows"); // fees are not member-readable
  const season = await q(`select * from horsegpt.producer_season_report(2026)`);
  expect(season.length === 0, "member gets someone's season report");
});
await check("event search: text, dates, state, distance and status tags; drafts never listed", async () => {
  const p = await producer(), m = await member();
  await event(p, { name: "Cowtown Classic", starts_on: "2027-03-01", close: new Date(Date.now() + 2 * 86400000).toISOString() });
  await as("authenticated", p);
  await db.query(`insert into horsegpt.events (name, slug, starts_on) values ('Cowtown Draft', 'cowtown-draft', '2027-03-02')`);
  await as("authenticated", m);
  const r = await q(`select * from horsegpt.event_search('cowtown', '2027-01-01', '2027-12-31', 'tx', 32.75, -97.33, 50)`);
  expect(r.length === 1 && /^closes_in_\dd$/.test(r[0].status_tag) && Number(r[0].distance_km) < 50, "search wrong: " + JSON.stringify(r));
  expect((await q(`select * from horsegpt.event_search('cowtown', null, null, 'OK')`)).length === 0, "state filter ignored");
});
await check("share links and public pages: server resolves tokens; public pages show released results with youth initials only", async () => {
  const p = await producer(), a = await member(), parent = await member(), m = await member();
  const ev = await event(p);
  const h = await horse(a, { name: "Public Horse" });
  const priv = await horse(a, { visibility: "private" });
  const kid = await riderPage(parent, { minor: true });
  await as("authenticated", p);
  await db.query(`update horsegpt.events set show_public = true where id = $1`, [ev.event]);
  const slug = (await one(`select slug from horsegpt.events where id = $1`, [ev.event])).slug;
  const e1 = await enter(a, ev, { animal: h, horseName: "Public Horse", riderName: "Adult" });
  const e2 = await enter(parent, ev, { rider: kid, riderName: "Jane Doe Fullname" });
  await as("authenticated", p);
  await db.query(`select horsegpt.office_save_run($1, 15.0)`, [e1]);
  await db.query(`select horsegpt.office_save_run($1, 15.4)`, [e2]);
  await db.query(`select horsegpt.class_finalize($1)`, [ev.cls]);
  await as("authenticated", a);
  const tok = (await one(`select horsegpt.share_link_create('pedigree', $1, 30) t`, [h])).t;
  await as("authenticated", m);
  await mustFail(`select horsegpt.share_link_create('horse', $1)`, [priv], /HG_NOT_ALLOWED/);
  expect(await n(`select count(*) n from horsegpt.share_links`) === 0, "member sees others' share links");
  await as("service_role", null);
  const res = await one(`select * from horsegpt.share_link_resolve($1)`, [tok]);
  expect(res.kind === "pedigree" && res.target_id === h, "token not resolved");
  const page = (await one(`select horsegpt.public_event_page($1) j`, [slug])).j;
  const rows = page.classes[0].results;
  expect(rows.length === 2 && rows.some((r) => r.rider === "J. D.") && !rows.some((r) => r.rider === "Jane Doe Fullname"), "youth name on public page: " + JSON.stringify(rows));
  const hp = (await one(`select horsegpt.public_horse_results($1) j`, [h])).j;
  expect(hp.horse.name === "Public Horse" && hp.results.length === 1, "public horse page wrong");
  expect((await one(`select horsegpt.public_horse_results($1) j`, [priv])).j === null, "private horse has a public page");
  await as("authenticated", a);
  const sid = (await one(`select id from horsegpt.share_links`)).id;
  await db.query(`select horsegpt.share_link_revoke($1)`, [sid]);
  await as("service_role", null);
  expect((await q(`select * from horsegpt.share_link_resolve($1)`, [tok])).length === 0, "revoked token still works");
  await as("authenticated", p);
  await db.query(`update horsegpt.events set show_public = false where id = $1`, [ev.event]);
  await as("service_role", null);
  expect((await one(`select horsegpt.public_event_page($1) j`, [slug])).j === null, "non-public event has a public page");
});
await check("watches and alerts: watchers_for finds followers of a rider; search and name check helpers", async () => {
  const a = await member(), b = await member();
  const page = await riderPage(a);
  await horse(a, { name: "Firewater Flash" });
  await as("authenticated", b);
  await db.query(`insert into horsegpt.watches (target_kind, profile_id, alert_kinds, channel) values ('rider_profile', $1, '{up_next,results}', 'both')`, [page]);
  const s = await q(`select * from horsegpt.animal_search('firewater')`);
  expect(s.length === 1, "animal search missed");
  const nc = await one(`select * from horsegpt.animal_name_check('Firewater Flash')`);
  expect(nc.exact_count === 1, "name check wrong");
  const nc2 = await one(`select * from horsegpt.animal_name_check('Firewater Flame')`);
  expect(nc2.exact_count === 0 && nc2.similar_names.includes("Firewater Flash"), "similar names missing");
  await as("service_role", null);
  const w = await q(`select * from horsegpt.watchers_for('rider_profile', $1, 'up_next')`, [page]);
  expect(w.length === 1 && w[0].user_id === b && w[0].channel === "both", "watchers wrong");
});

await finish();
