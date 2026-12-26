// Files a day, people on a chat project and fantasy picks follow the Admin settings (migration 20261224199500).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_last_three_limits.mjs
import { createHash } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { showWithField } from "./harness/wave5_groups-helpers.mjs";

const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const set = async (key, n) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(n)]); };
const sha = (s) => createHash("sha256").update(s).digest("hex");
const must = (ok, why) => { if (!ok) throw new Error(why); };

await check("they start at the numbers that were fixed in the code", async () => {
  await asOwner();
  for (const [key, n] of [["uploads_per_day", 200], ["chat_project_people_max", 25], ["fantasy_picks_max", 5]])
    must((await one(`select horsegpt.setting_int($1) n`, [key])).n === n, key);
});
await check("files a day follow the setting, up and down, and an upload keeps where it came from", async () => {
  const a = await member();
  const add = (n, source) => [`select * from horsegpt.upload_create($1, 'image/jpeg', 10, $2, p_source => $3)`, [`${a}/${n}.jpg`, sha(`${a}${n}`), source]];
  await set("uploads_per_day", 1);
  await as("authenticated", a);
  await db.query(...add(1, "camera"));
  await mustFail(...add(2, "chat"), /HG_UPLOAD_LIMIT: 1 files a day/);
  await set("uploads_per_day", 2);
  await as("authenticated", a);
  await db.query(...add(2, null));
  await asOwner();
  const kept = (await db.query(`select source from horsegpt.uploads where owner_id = $1 order by file_path`, [a])).rows.map((r) => r.source);
  must(kept.join() === "camera,other", kept.join());
});
await check("people on a chat project follow the setting; sharing again changes the role and keeps the day", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await set("chat_project_people_max", 1);
  const no = async (id) => { await asOwner(); return (await one(`select member_no n from horsegpt.accounts where user_id = $1`, [id])).n; };
  const [bNo, cNo] = [await no(b), await no(c)];
  await as("authenticated", a);
  const p = (await one(`select horsegpt.project_create('Sample') id`)).id;
  const share = `select horsegpt.project_share($1, $2, $3)`;
  await db.query(share, [p, bNo, "viewer"]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.project_members set added_at = '2026-01-02' where project_id = $1`, [p]);
  await as("authenticated", a);
  await db.query(share, [p, bNo, "editor"]);
  await mustFail(share, [p, cNo, "viewer"], /HG_MEMBER_LIMIT: 1 people/);
  await asOwner();
  const row = await one(`select role, added_at::date::text d from horsegpt_lockbox.project_members where project_id = $1`, [p]);
  must(row.role === "editor" && row.d === "2026-01-02", JSON.stringify(row));
  await set("chat_project_people_max", 2);
  await as("authenticated", a);
  await db.query(share, [p, cNo, "viewer"]);
});
await check("fantasy picks follow the setting", async () => {
  const [boss, fan] = [await member(), await member()];
  const { ev } = await showWithField(boss);
  const pick = (horse, rider) => [`select horsegpt.fantasy_pick($1, $2, $3)`, [ev, horse, rider]];
  await set("fantasy_picks_max", 1);
  await as("authenticated", fan);
  await db.query(...pick("Sample Spin Doctor", "Sample Rider A"));
  await mustFail(...pick("Sample Slide Away", "Sample Rider B"), /HG_PICKS_FULL: 1 picks/);
  await set("fantasy_picks_max", 2);
  await as("authenticated", fan);
  await db.query(...pick("Sample Slide Away", "Sample Rider B"));
});
await finish();
