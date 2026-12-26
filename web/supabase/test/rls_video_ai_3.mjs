// Database tests for filmed runs: what a run gives away, who may write under it, and that nothing opens a closed run (migrations 20261225220200 and 220300).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_video_ai_3.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, linkParent } from "./harness/profiles_social-helpers.mjs";
import { cards, coach, file, follow, grown, horse, minor, save, saveRow, sees, setAudience, shareHorse } from "./harness/video_ai-helpers.mjs";

const RULE = /row-level security/;
const logs = async (who, log) => { await as("authenticated", who); return count(`select count(*) n from horsegpt.training_logs where id = $1`, [log]); };
const detail = async (who, log) => { await as("authenticated", who); return (await one(`select horsegpt.video_run_get($1) r`, [log])).r; };
const write = async (who, log, body = "nice turn") => {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.video_comments (training_log_id, body) values ($1, $2)`, [log, body]);
};
const refused = async (who, log, why = RULE) => {
  await as("authenticated", who);
  await mustFail(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'let me in')`, [log], why);
};
const block = async (who, whom) => {
  await asOwner();
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [who, whom]);
};
const hide = async (log) => { await asOwner(); await db.query(`update horsegpt.video_runs set hidden_at = now() where log_id = $1`, [log]); };
const say = async (who, log) => {
  await as("authenticated", who);
  return db.query(`insert into horsegpt.video_comments (training_log_id, body, voice_path, voice_ms) values ($1, 'listen', $2, 2000)`, [log, `${who}/voice/${randomUUID()}.m4a`]);
};
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]); };

await check("an open run gives a stranger the card only: not the account ids, the parent, a private horse, the marks or the comment writers", async () => {
  await asOwner();
  const [parent, stranger] = [await grown(), await grown()];
  const kid = await minor(12);
  await linkParent(parent, kid);
  const animal = await horse(kid, "Sample Dash", { visibility: "private" });
  const log = await save(kid, { animal, marks: [{ part: "nose", spot: "start", at_ms: 1000, how: "hand" }] });
  await setAudience(parent, log, "everyone");
  await write(kid, log);
  const seen = await detail(stranger, log);
  assert(seen !== null && seen.marks.length === 1, "the run is open");
  assert(seen.audience_held === false, "nothing says a parent chose");
  assert(seen.animal_id === null && seen.horse_name === null && seen.owner_no === null, "no private horse, no member number");
  await as("authenticated", stranger);
  for (const table of ["video_runs", "video_run_marks", "video_comments"]) assert((await count(`select count(*) n from horsegpt.${table}`)) === 0, `${table} shows no rows`);
  assert((await count(`select count(*) n from horsegpt.video_comment_list($1)`, [log])) === 1, "the comment itself is there");
  assert((await detail(kid, log)).audience_held === true && (await detail(parent, log)).audience_held === true, "the rider and the parent know");
  await as("authenticated", kid);
  assert((await count(`select count(*) n from horsegpt.video_runs where log_id = $1`, [log])) === 1, "the rider reads their own row");
});

await check("a writer takes their own comment back on a run that isn't theirs, and nobody else's", async () => {
  await asOwner();
  const [rider, one1, two] = [await grown(), await grown(), await grown()];
  const log = await save(rider);
  await write(one1, log);
  await as("authenticated", two);
  assert((await db.query(`delete from horsegpt.video_comments where training_log_id = $1`, [log])).rowCount === 0, "not somebody else's");
  await as("authenticated", one1);
  assert((await db.query(`delete from horsegpt.video_comments where training_log_id = $1`, [log])).rowCount === 1, "their own");
});

await check("a young rider's team run: an adult who shares the horse can't write, a linked parent and an invited coach can", async () => {
  await asOwner();
  const [owner, mate, parent, trainer] = [await grown(), await grown(), await grown(), await grown()];
  const teen = await minor(15);
  const animal = await horse(owner);
  for (const who of [mate, teen, trainer]) await shareHorse(owner, animal, who);
  const log = await save(teen, { animal, audience: "team" });
  assert(await sees(mate, log), "the team sees the run");
  await refused(mate, log);
  await refused(owner, log);
  await asOwner();
  await linkParent(parent, teen);
  await write(parent, log);
  await follow(teen, trainer);
  await coach(teen, trainer, log);
  assert((await detail(trainer, log)).can_comment === true, "the screen lets the coach write");
  await write(trainer, log);
});

await check("a member the rider blocked can't open or write under a run, even as the horse's owner", async () => {
  await asOwner();
  const [owner, rider] = [await grown(), await grown()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  for (const audience of ["team", "followers", "everyone"]) {
    const row = await saveRow(rider, { animal, audience });
    if (audience === "team") await write(owner, row.log);
    await block(rider, owner);
    assert(!(await sees(owner, row.log)) && !(await file(owner, row.path)) && (await logs(owner, row.log)) === 0, `${audience}: run, file and log are closed`);
    await refused(owner, row.log);
    await asOwner();
    await db.query(`delete from horsegpt.blocks`);
  }
});

await check("changing what a log says it is opens nothing: only me and a take-down hold for somebody who may edit the horse", async () => {
  await asOwner();
  const [owner, rider] = [await grown(), await grown()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  const row = await saveRow(rider, { animal, audience: "team", notes: "between us" });
  await as("authenticated", owner);
  await db.query(`update horsegpt.training_logs set source = 'manual' where id = $1`, [row.log]);
  for (const close of [() => setAudience(rider, row.log, "only_me"), async () => { await setAudience(rider, row.log, "team"); await hide(row.log); }]) {
    await close();
    assert(!(await sees(owner, row.log)) && !(await file(owner, row.path)) && (await logs(owner, row.log)) === 0, "run, file and log are closed");
    await refused(owner, row.log);
  }
  assert((await logs(rider, row.log)) === 1, "the rider keeps the log");
});

await check("somebody who may edit the horse can't take a run over or delete it; the rider can delete it", async () => {
  await asOwner();
  const [owner, rider, friend] = [await grown(), await grown(), await grown()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  const row = await saveRow(rider, { animal, audience: "team", notes: "between us" });
  await write(owner, row.log);
  await as("authenticated", owner);
  await mustFail(`update horsegpt.training_logs set rider_id = $2 where id = $1`, [row.log, owner], /HG_NOT_YOURS/);
  await db.query("savepoint invite");
  let why = "";
  await coach(owner, friend, row.log).catch((e) => { why = e.message; });
  await db.query("rollback to savepoint invite");
  assert(/HG_/.test(why), `can't invite anybody to it, got: ${why}`);
  await as("authenticated", owner);
  assert((await db.query(`delete from horsegpt.training_logs where id = $1`, [row.log])).rowCount === 0, "can't delete it");
  assert((await db.query(`update horsegpt.training_logs set how_it_went = 4 where id = $1`, [row.log])).rowCount === 1, "still edits the horse's log");
  await setAudience(rider, row.log, "only_me");
  assert((await logs(owner, row.log)) === 0 && !(await sees(owner, row.log)) && !(await sees(friend, row.log)), "only me closes it for both");
  await as("authenticated", rider);
  assert((await db.query(`delete from horsegpt.training_logs where id = $1`, [row.log])).rowCount === 1, "the rider deletes it");
});

await check("a run for followers stays out of the horse team's training log until they follow; a run for everyone doesn't, also with the public list off", async () => {
  await asOwner();
  const [owner, rider, stranger] = [await grown(), await grown(), await grown()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  const log = await save(rider, { animal, audience: "followers", notes: "for my own eyes" });
  assert((await logs(owner, log)) === 0 && !(await sees(owner, log)), "the owner doesn't follow");
  await refused(owner, log);
  await follow(owner, rider);
  assert((await logs(owner, log)) === 1 && (await sees(owner, log)), "a follower does see it");
  const open = await save(rider, { animal });
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'video_runs_public'`);
  assert((await logs(owner, open)) === 1 && (await sees(owner, open)), "the team keeps it");
  assert(!(await sees(stranger, open)), "a stranger doesn't");
});

await check("an invited coach loses everything while staff have the run down, and gets it back after", async () => {
  await asOwner();
  const [rider, trainer] = [await grown(), await grown()];
  const row = await saveRow(rider, { audience: "only_me" });
  await coach(rider, trainer, row.log);
  await write(trainer, row.log);
  const page = async () => [await count(`select count(*) n from horsegpt.coaching_log($1)`, [row.log]), await count(`select count(*) n from horsegpt.coaching_comments($1)`, [row.log]),
    await count(`select count(*) n from horsegpt.coaching_list()`)].join();
  assert((await page()) === "1,1,1", "the coaching page works");
  await hide(row.log);
  assert(!(await sees(trainer, row.log)) && !(await file(trainer, row.path)), "run and file are closed");
  assert((await page()) === "0,0,0", "so is the coaching page");
  await refused(trainer, row.log);
  await asOwner();
  await db.query(`update horsegpt.video_runs set hidden_at = null where log_id = $1`, [row.log]);
  await as("authenticated", trainer);
  assert((await page()) === "1,1,1", "back again");
});

await check("coaching on a ride that isn't a filmed run works as before", async () => {
  await asOwner();
  const [rider, trainer] = [await grown(), await grown()];
  await as("authenticated", rider);
  const { id } = await one(`insert into horsegpt.training_logs (kind, video_path, source) values ('ride', $1, 'manual') returning id`, [`user/${rider}/coaching/a.mp4`]);
  await coach(rider, trainer, id);
  await write(trainer, id);
  assert((await count(`select count(*) n from horsegpt.coaching_log($1)`, [id])) === 1, "the coach opens it");
});

await check("Admin's two choices for riders under 18: where a new run starts, and voice notes from other adults", async () => {
  await asOwner();
  const [adult, teen] = [await grown(), await minor(15)];
  const start = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.video_start_audience() a`)).a; };
  assert((await start(teen)) === "everyone" && (await start(await minor(12))) === "only_me", "as it starts today");
  const log = await save(teen);
  await say(adult, log);
  await setting("video_default_audience_young", "followers");
  assert((await start(teen)) === "followers" && (await start(adult)) === "everyone", "only riders under 18 change");
  assert(!(await sees(adult, await save(teen))), "a new run follows the setting");
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'video_voice_to_young'`);
  await as("authenticated", adult);
  await db.query("savepoint s");
  let why = "";
  await say(adult, log).catch((e) => { why = e.message; });
  await db.query("rollback to savepoint s");
  assert(/HG_VOICE_YOUNG/.test(why), `refused, got: ${why}`);
  assert((await detail(adult, log)).can_voice === false && (await detail(teen, log)).can_voice === true, "the button follows");
  await write(adult, log);
});

await finish();
