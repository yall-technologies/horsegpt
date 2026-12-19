// Track B settings change file (20261219111000): message and horse daily limits are admin-panel rows, not fixed numbers.
// Proves a changed row changes the limit, an empty row means no limit, and today's numbers are what the rows start at.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_track_b_settings.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member } from "./harness/profiles_social-helpers.mjs";

const setRow = async (key, json) => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, json]);
};

await check("rows start at today's numbers, with their rules", async () => {
  await asOwner();
  const rows = (await db.query(`select key, value, nullable from horsegpt.system_settings where key in
    ('messages_daily_send_limit','messages_group_daily_send_limit','messages_thread_page','horse_add_daily_limit',
     'horse_files_per_upload','horse_file_max_mb','horse_photo_max_mb') order by key`)).rows;
  const got = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  assert(JSON.stringify(got) === JSON.stringify({ horse_add_daily_limit: 50, horse_file_max_mb: 50, horse_files_per_upload: 20,
    horse_photo_max_mb: 5, messages_daily_send_limit: 100, messages_group_daily_send_limit: 200, messages_thread_page: 40 }), JSON.stringify(got));
  await mustFail(`update horsegpt.system_settings set value = '0'::jsonb where key = 'messages_thread_page'`, [], /HG_BAD_VALUE/);
  const sw = await one(`select count(*)::int n from horsegpt.feature_switches where key in ('my_horses_app_on','messages_app_on') and enabled`);
  assert(sw.n === 2, "app switches missing");
});

await check("message daily limit follows its row; empty means no limit", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await setRow("messages_daily_send_limit", "2");
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_send($1, 'one', '[]', null)`, [t]);
  await db.query(`select horsegpt.dm_send($1, 'two', '[]', null)`, [t]);
  await mustFail(`select horsegpt.dm_send($1, 'three', '[]', null)`, [t], /HG_RATE_LIMIT: 2 messages a day/);
  await setRow("messages_daily_send_limit", "null");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_send($1, 'three', '[]', null)`, [t]);
});

await check("horse daily limit follows its row; page limit unchanged", async () => {
  await asOwner();
  const a = await member();
  await setRow("horse_add_daily_limit", "1");
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animals (name) values ('Sample Quick Bay')`);
  await mustFail(`insert into horsegpt.animals (name) values ('Sample Second Bay')`, [], /HG_RATE_LIMIT: 1 a day/);
  await setRow("horse_add_daily_limit", "null");
  await as("authenticated", a);
  await db.query(`insert into horsegpt.animals (name) values ('Sample Second Bay')`);
});

await finish();
