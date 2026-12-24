// Partner keys: the one-minute and daily limits, and calls that arrive together (SAAS-184).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_partner_burst.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { member } from "./harness/billing_admin-helpers.mjs";

const eq = (got, want, what) => { if (got !== want) throw new Error(`${what}: got ${got}, want ${want}`); };
const newKey = async (owner) => {
  await asOwner();
  const hash = randomUUID();
  await db.query(`insert into horsegpt.public_api_keys (owner_user_id, key_hash, label) values ($1, $2, 'Test')`, [owner, hash]);
  return hash;
};
const take = async (hash) => { await as("service_role", null); return (await db.query(`select * from horsegpt.api_key_take($1, '/v1/chat')`, [hash])).rows[0]; };
const limits = async (minute, day) => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = to_jsonb($1::int) where key = 'partner_per_minute_limit'`, [minute]);
  await db.query(`update horsegpt.ai_runtime_settings set value_int = $1 where key = 'public_api_daily_cap'`, [day]);
};
const age = async (hash, by) => { await asOwner(); await db.query(`update horsegpt.public_api_keys set recent_calls = array(select t - $2::interval from unnest(recent_calls) t) where key_hash = $1`, [hash, by]); };

await check("over the minute limit is refused with the seconds left, and the window slides", async () => {
  await limits(3, 100);
  const key = await newKey(await member());
  for (let i = 0; i < 3; i++) eq((await take(key)).outcome, "ok", `call ${i + 1}`);
  const refused = await take(key);
  eq(refused.outcome, "minute", "call 4");
  if (refused.retry_after < 55 || refused.retry_after > 60) throw new Error(`wait was ${refused.retry_after}`);
  await age(key, "45 seconds");
  const later = await take(key);
  if (later.retry_after < 10 || later.retry_after > 15) throw new Error(`wait after 45 s was ${later.retry_after}`);
  await age(key, "20 seconds");
  eq((await take(key)).outcome, "ok", "after a minute");
});
await check("each key has its own limit", async () => {
  await limits(1, 100);
  const owner = await member();
  const [a, b] = [await newKey(owner), await newKey(owner)];
  eq((await take(a)).outcome, "ok", "first key");
  eq((await take(a)).outcome, "minute", "first key again");
  eq((await take(b)).outcome, "ok", "second key");
});
await check("the daily cap says how long until the next day (UTC)", async () => {
  await limits(100, 2);
  const key = await newKey(await member());
  await take(key); await take(key);
  const refused = await take(key);
  eq(refused.outcome, "day", "call 3");
  if (refused.retry_after < 1 || refused.retry_after > 86400) throw new Error(`wait was ${refused.retry_after}`);
});
await check("a call with no answer gives back the day, not the minute", async () => {
  await limits(2, 1);
  const key = await newKey(await member());
  const { meter_id } = await take(key);
  await db.query(`select horsegpt.api_key_give_back($1)`, [meter_id]);
  eq((await take(key)).outcome, "ok", "same day, second try");
  eq((await take(key)).outcome, "minute", "third try in the minute");
});
await check("a wrong or switched-off key is invalid, and a missing limit lets nobody in", async () => {
  const key = await newKey(await member());
  eq((await take("nope")).outcome, "invalid", "wrong key");
  await asOwner(); await db.query(`update horsegpt.ai_runtime_settings set value_int = null where key = 'public_api_daily_cap'`);
  eq((await take(key)).outcome, "unset", "no daily cap");
  await asOwner(); await db.query(`update horsegpt.public_api_keys set enabled = false where key_hash = $1`, [key]);
  eq((await take(key)).outcome, "invalid", "switched off");
});
await check("members and visitors can't call either function", async () => {
  const uid = await member();
  for (const [role, id] of [["authenticated", uid], ["anon", null]]) {
    await as(role, id);
    await mustFail(`select * from horsegpt.api_key_take('x', 'y')`, [], /permission denied/);
    await mustFail(`select horsegpt.api_key_give_back(gen_random_uuid())`, [], /permission denied/);
  }
});
await check("40 calls at once on one key: exactly the limit gets through", async () => {
  const hash = randomUUID();
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
  try {
    await pool.query(`insert into horsegpt.public_api_keys (owner_user_id, key_hash, label) values (gen_random_uuid(), $1, 'Test')`, [hash]);
    const limit = (await pool.query(`select horsegpt.setting_int('partner_per_minute_limit') n`)).rows[0].n;
    const got = await Promise.all(Array.from({ length: 40 }, () => pool.query(`select outcome from horsegpt.api_key_take($1, 'burst')`, [hash])));
    eq(got.filter((r) => r.rows[0].outcome === "ok").length, limit, "let through");
  } finally {
    await pool.query(`delete from horsegpt.public_api_meter where key_id in (select id from horsegpt.public_api_keys where key_hash = $1)`, [hash]);
    await pool.query(`delete from horsegpt.public_api_keys where key_hash = $1`, [hash]);
    await pool.end();
  }
});
await finish();
