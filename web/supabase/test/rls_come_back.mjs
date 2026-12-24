// Who comes back: counted right, only days that are over, admins only, and never saying who.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, count } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const joined = async (daysAgo) => {
  const id = await member();
  await asOwner();
  await db.query(`update horsegpt.accounts set created_at = now() - make_interval(days => $2) where user_id = $1`, [id, daysAgo]);
  return id;
};
const opened = async (id, ...daysAgo) => {
  await asOwner();
  for (const n of daysAgo) await db.query(`insert into horsegpt.member_active_days (user_id, day) values ($1, horsegpt.app_day(now()) - $2::integer)`, [id, n]);
};
const horse = async (owner) => { await as("authenticated", owner); return (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Test Horse') returning id`, [owner])).id; };
const report = async (boss) => { await as("authenticated", boss); return (await one(`select horsegpt.admin_come_back() r`)).r; };
const day = (r, n) => r.all.find((d) => d.day === n);

await check("opening the app twice in a day is one row, and only for yourself", async () => {
  const a = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.note_active_day()`);
  await db.query(`select horsegpt.note_active_day()`);
  await mustFail(`insert into horsegpt.member_active_days (user_id, day) values ('${a}', current_date - 1)`);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.member_active_days where user_id = $1`, [a]) === 1, "one row");
});

await check("day 1, 7 and 30 count only members whose day is over", async () => {
  const boss = await admin();
  const before = await report(boss);
  const old = await joined(40), week = await joined(8), fresh = await joined(1);
  await opened(old, 40, 39, 10); // day 1 and day 30
  await opened(week, 8, 2); // day 6 only, so not on day 1 but later than it
  await opened(fresh, 1, 0); // day 1 is today, so it isn't over
  await opened(boss, 1, 0);
  const r = await report(boss);
  const add = (n, k) => day(r, n)[k] - (day(before, n)?.[k] ?? 0);
  assert(add(1, "could") === 2 && add(1, "on_day") === 1 && add(1, "later") === 2, `day 1: ${JSON.stringify(r.all)}`);
  assert(add(7, "could") === 2 && add(7, "on_day") === 0 && add(7, "later") === 1, `day 7: ${JSON.stringify(r.all)}`);
  assert(add(30, "could") === 1 && add(30, "on_day") === 1 && add(30, "later") === 1, `day 30: ${JSON.stringify(r.all)}`);
  assert(r.active.today - before.active.today === 1, "admins aren't counted as members");
});

await check("a first horse is kept once, added or claimed, and splits who came back", async () => {
  const boss = await admin();
  const [a, b] = [await member(), await member()];
  await horse(a);
  const second = await horse(a);
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_transfer', 'on', false)`);
  await db.query(`update horsegpt.animals set owner_id = $1 where id = $2`, [b, second]);
  await db.query(`select set_config('horsegpt.allow_transfer', 'off', false)`);
  const how = async (u) => (await one(`select string_agg(how, ',') h from horsegpt.member_first_horses where user_id = $1`, [u])).h;
  assert(await how(a) === "added" && await how(b) === "claimed", "first horses");
  assert((await report(boss)).with_horse >= 2, "counted");
});

await check("test accounts are left out and the report names nobody", async () => {
  const [boss, a] = [await admin(), await joined(3)];
  await opened(a, 0);
  const before = await report(boss);
  await asOwner();
  await db.query(`update horsegpt.accounts set is_test = true where user_id = $1`, [a]);
  const r = await report(boss);
  assert(before.members - r.members === 1 && before.active.today - r.active.today === 1, "test account out");
  assert(!JSON.stringify(before).includes(a), "no ids");
});

await check("a member can't read the report or the days, and signed-out people can't add any", async () => {
  await as("authenticated", await member());
  await mustFail(`select horsegpt.admin_come_back()`);
  await mustFail(`select * from horsegpt.member_active_days`);
  await mustFail(`select * from horsegpt.member_first_horses`);
  await as("anon", null);
  await mustFail(`select horsegpt.note_active_day()`);
});

await finish();
