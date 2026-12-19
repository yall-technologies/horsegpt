// StatBook (Results and standings), part 4: alert delivery (W17, W31) and the weekly digest (W32). A posted placing
// alerts followers of the event, horse and rider once, through the app's notifications; hold-until-watched hides
// the placing; a linked parent gets a copy; each alert kind has its own Admin switch; class-coming-up uses the
// follower's lead time; the digest goes out once a week on the Admin day. Only the server can send.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_4.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, q, n, expect, member, producer, event, horse } from "./harness/horses_results-helpers.mjs";

const flag = (key, on) => db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
const follow = (kind, ref, alerts, hold = false) => db.query(`select horsegpt.follow_target($1, $2, 'SAMPLE', $3, $4, null)`, [kind, ref, alerts, hold]);
const notes = (uid) => q(`select kind, title, body from horsegpt.notifications where user_id = $1 and category = 'results' order by created_at`, [uid]);
const post = (ev, extra = {}) => db.query(
  `insert into horsegpt.results (event_id, class_id, place, horse_name, animal_id, time_text, money_cents, status, rider_opt_in)
   values ($1, $2, $3, 'SAMPLE STAR', $4, '15.10', $5, 'official', true)`, [ev.event, ev.cls, extra.place ?? null, extra.animal ?? null, extra.money ?? 0]);

await check("event followers get Results posted once per event; horse followers get ran and placed", async () => {
  const P = await producer(), F = await member(), O = await member();
  const ev = await event(P, { name: "SAMPLE ALERT SHOW" });
  const h = await horse(O, { visibility: "public" });
  await as("authenticated", F);
  await follow("event", ev.event, ["results_up"]);
  await follow("horse", h, ["results_up", "placed"]);
  await asOwner();
  await post(ev, { place: 1, animal: h, money: 50000 });
  await post(ev, { place: 2 });
  const got = await notes(F);
  expect(got.filter((x) => x.kind === "results_results_up" && /Results posted: SAMPLE ALERT SHOW/.test(x.title)).length === 1, `event alerts ${JSON.stringify(got)}`);
  expect(got.some((x) => x.kind === "results_placed" && /placed 1/.test(x.title)), "no placed alert");
  expect(got.some((x) => x.kind === "results_results_up" && / ran at /.test(x.title)), "no ran alert");
});

await check("hold-until-watched hides the placing; a linked parent gets a copy", async () => {
  const P = await producer(), F = await member(), G = await member(), O = await member();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
                  where gp.user_id = $1 and gt.user_id = $2`, [G, F]);
  const ev = await event(P, { name: "SAMPLE HOLD SHOW" });
  const h = await horse(O, { visibility: "public" });
  await as("authenticated", F);
  await follow("horse", h, ["placed"], true);
  await asOwner();
  await post(ev, { place: 1, animal: h, money: 100 });
  const mine = await notes(F), parent = await notes(G);
  expect(mine.length === 1 && mine[0].title === "Results are in. Watch first, then open." && mine[0].body == null, `held ${JSON.stringify(mine)}`);
  expect(parent.length === 1 && parent[0].title.startsWith("For your child: "), `parent ${JSON.stringify(parent)}`);
});

await check("an alert kind switched off sends nothing; draft events send nothing", async () => {
  const P = await producer(), F = await member(), O = await member();
  const h = await horse(O, { visibility: "public" });
  await as("authenticated", F);
  await follow("horse", h, ["placed"]);
  await asOwner();
  await flag("results_alert_placed", false);
  const ev = await event(P, { name: "SAMPLE OFF SHOW" });
  await post(ev, { place: 1, animal: h, money: 100 });
  await flag("results_alert_placed", true);
  const draft = await event(P, { name: "SAMPLE DRAFT ALERT", status: "draft" });
  await post(draft, { place: 1, animal: h, money: 100 });
  expect((await notes(F)).length === 0, "alert sent while off or for a draft");
});

await check("class coming up: inside the follower's lead time, once per entry; lead must be an offered time", async () => {
  const P = await producer(), F = await member(), O = await member();
  const ev = await event(P, { name: "SAMPLE SOON SHOW" });
  const h = await horse(O, { visibility: "public" });
  // No ride time on the entry (the office sets those), so the class's program time is used.
  await db.query(`insert into horsegpt.entries (event_id, class_id, animal_id, rider_name, horse_name, entrant_id)
                  values ($1, $2, $3, 'SAMPLE RIDER', 'SAMPLE STAR', $4)`, [ev.event, ev.cls, h, O]);
  await db.query(`insert into horsegpt.event_schedule (event_id, class_id, label, starts_at) values ($1, $2, 'SAMPLE OPEN', now() + interval '8 minutes')`, [ev.event, ev.cls]);
  await as("authenticated", F);
  await follow("horse", h, ["class_approaching"]);
  await mustFail(`select horsegpt.set_follow_lead('horse', $1, 7)`, [h], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.set_follow_lead('horse', $1, 10)`, [h]);
  await mustFail(`select horsegpt.results_class_alerts()`, [], /permission denied/);
  await as("service_role", null);
  const first = Number((await one(`select horsegpt.results_class_alerts() n`)).n), again = Number((await one(`select horsegpt.results_class_alerts() n`)).n);
  await asOwner();
  expect(first >= 1 && again === 0, `sent ${first} then ${again}`);
  expect((await notes(F)).some((x) => x.kind === "results_class_approaching"), "no class alert");
});

await check("weekly digest: only on the Admin day, once a week, only by the server", async () => {
  const F = await member();
  await as("authenticated", F);
  await follow("board", "sample-digest-board", []);
  await mustFail(`select horsegpt.results_digest()`, [], /permission denied/);
  await asOwner();
  const today = (await one(`select trim(to_char(now(), 'FMDay')) d`)).d;
  await db.query(`update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'results_digest_day'`, [today === "Monday" ? "Tuesday" : "Monday"]);
  await as("service_role", null);
  const off = Number((await one(`select horsegpt.results_digest() n`)).n);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'results_digest_day'`, [today]);
  await as("service_role", null);
  const on = Number((await one(`select horsegpt.results_digest() n`)).n), again = Number((await one(`select horsegpt.results_digest() n`)).n);
  await asOwner();
  expect(off === 0 && on >= 1 && again === 0, `digest ${off}/${on}/${again}`);
  expect((await notes(F)).some((x) => x.kind === "results_digest"), "member got no digest");
  await db.query(`update horsegpt.system_settings set value = '"Monday"'::jsonb where key = 'results_digest_day'`);
});

await finish();
