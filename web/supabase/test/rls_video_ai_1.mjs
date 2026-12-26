// Database tests for filmed runs: who can open a run, its video and its log (migrations 20261225220100 to 220300).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_video_ai_1.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, admin, linkParent } from "./harness/profiles_social-helpers.mjs";
import { cards, coach, file, follow, grown, horse, minor, save, saveRow, sees, setAudience, shareHorse } from "./harness/video_ai-helpers.mjs";

await check("a new run is open to everybody by default, and Admin can change that for new runs only", async () => {
  await asOwner();
  const [rider, other] = [await grown(), await grown()];
  const first = await save(rider);
  assert(await sees(other, first), "a member can open a new run");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '"only_me"' where key = 'video_default_audience'`);
  const second = await save(rider);
  assert(!(await sees(other, second)), "the new start is Only me");
  assert(await sees(other, first), "the older run is unchanged");
});

await check("signed out: no run, no list, no save", async () => {
  await asOwner();
  const rider = await grown();
  const log = await save(rider);
  await as("anon", null);
  await mustFail(`select horsegpt.video_run_get($1)`, [log], /permission denied/);
  await mustFail(`select * from horsegpt.video_runs`, [], /permission denied/);
  await mustFail(`select horsegpt.video_run_list('everyone')`, [], /permission denied/);
  await mustFail(`select horsegpt.video_run_save('{}')`, [], /permission denied/);
});

await check("only me: hidden from a member, a follower and the horse's own team, in the run, the log, the file and the lists", async () => {
  await asOwner();
  const [rider, fan, mate] = [await grown(), await grown(), await grown()];
  const animal = await horse(rider);
  await shareHorse(rider, animal, mate);
  await follow(fan, rider);
  const row = await saveRow(rider, { animal, audience: "only_me" });
  for (const who of [fan, mate]) {
    assert(!(await sees(who, row.log)), "run is closed");
    assert((await count(`select count(*) n from horsegpt.training_logs where id = $1`, [row.log])) === 0, "log is closed");
    assert((await count(`select count(*) n from horsegpt.video_runs where log_id = $1`, [row.log])) === 0, "row is closed");
    assert(!(await file(who, row.path)), "file is closed");
    assert((await cards(who, "everyone")).length === 0 && (await cards(who, "horse", { animal })).length === 0, "no list has it");
  }
  await setAudience(rider, row.log, "team");
  assert(await sees(mate, row.log), "the team sees it");
  assert(await file(mate, row.path), "and its video");
  assert(!(await sees(fan, row.log)), "a follower doesn't");
  await setAudience(rider, row.log, "followers");
  assert(await sees(fan, row.log), "a follower sees it");
  await as("authenticated", rider);
  assert((await count(`select count(*) n from horsegpt.training_logs where id = $1`, [row.log])) === 1, "the rider keeps the log");
});

await check("a block closes a public run both ways, and the switch closes everybody's list", async () => {
  await asOwner();
  const [rider, other, third] = [await grown(), await grown(), await grown()];
  const log = await save(rider);
  await as("authenticated", rider);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [other]);
  assert(!(await sees(other, log)), "blocked member is out");
  assert(await sees(third, log), "others still in");
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'video_runs_public'`);
  assert(!(await sees(third, log)), "off means only the rider's own people");
  assert(await sees(rider, log), "the rider keeps it");
});

await check("a coach invited to an only-me run opens the run and the video, and loses both when taken off", async () => {
  await asOwner();
  const [rider, trainer] = [await grown(), await grown()];
  const row = await saveRow(rider, { audience: "only_me" });
  assert(!(await file(trainer, row.path)), "closed before");
  await coach(rider, trainer, row.log);
  assert(await sees(trainer, row.log), "open to the coach");
  assert(await file(trainer, row.path), "video too");
  await as("authenticated", rider);
  await asOwner();
  await db.query(`update horsegpt.video_shares set revoked_at = now() where training_log_id = $1`, [row.log]);
  assert(!(await sees(trainer, row.log)) && !(await file(trainer, row.path)), "closed after");
});

await check("nobody opens another member's video by writing its address on their own ride or run", async () => {
  await asOwner();
  const [rider, thief] = [await grown(), await grown()];
  const row = await saveRow(rider, { audience: "only_me" });
  await as("authenticated", thief);
  await mustFail(`insert into horsegpt.training_logs (kind, video_path, source) values ('ride', $1, 'manual')`, [row.path], /HG_NOT_YOUR_VIDEO/);
  await mustFail(`select horsegpt.video_run_save(jsonb_build_object('video_path', $1::text))`, [row.path], /HG_NO_VIDEO/);
  await mustFail(`select horsegpt.video_run_save(jsonb_build_object('video_path', $1::text, 'poster_path', $2::text, 'video_ms', 1000, 'start_ms', 0, 'finish_ms', 1000))`,
    [`${thief}/video/${randomUUID()}.mp4`, row.path], /HG_NOT_YOUR_VIDEO|check constraint/);
  await db.query(`insert into horsegpt.training_logs (kind, video_path, source) values ('ride', $1, 'manual')`, [`user/${thief}/coaching/a.mp4`]);
});

await check("under 13: without a parent a run stays private and can't be shared; with one it can, and it closes if the parent leaves", async () => {
  await asOwner();
  const [parent, other] = [await grown(), await grown()];
  const child = await minor(10);
  const log = await save(child);
  assert(!(await sees(other, log)), "starts private");
  await as("authenticated", child);
  assert((await one(`select horsegpt.video_me_ok() ok`)).ok === false, "no AI and no sharing yet");
  await mustFail(`select horsegpt.video_run_audience($1, 'everyone')`, [log], /HG_PARENT_NEEDED/);
  await asOwner();
  await linkParent(parent, child);
  assert(await sees(parent, log), "the parent sees a private run");
  await setAudience(child, log, "everyone");
  assert(await sees(other, log), "shared with a parent linked");
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  assert(!(await sees(other, log)), "closes when the link ends");
});

await check("a parent sets who sees a teen's run, and the teen can't open it wider", async () => {
  await asOwner();
  const [parent, stranger] = [await grown(), await grown()];
  const teen = await minor(15);
  await linkParent(parent, teen);
  const log = await save(teen);
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.video_run_audience($1, 'only_me')`, [log], /HG_NOT_FOUND/);
  await setAudience(parent, log, "only_me");
  await as("authenticated", teen);
  await mustFail(`select horsegpt.video_run_audience($1, 'everyone')`, [log], /HG_PARENT_SET/);
  await setAudience(parent, log, "followers");
  await setAudience(teen, log, "only_me");
});

await check("a teen's name is short for people they don't know, and there is no link to their page", async () => {
  await asOwner();
  const [other, teen] = [await grown(), await minor(15)];
  const log = await save(teen);
  await as("authenticated", other);
  const run = (await one(`select horsegpt.video_run_get($1) r`, [log])).r;
  assert(/^Young rider /.test(run.owner_name), run.owner_name);
  assert(run.owner_no === null, "no member number");
});

await check("staff: a report hides a run from everyone but the rider, tells the rider, and can be undone; members can't", async () => {
  await asOwner();
  const [rider, other, boss] = [await grown(), await grown(), await admin()];
  const row = await saveRow(rider);
  await as("authenticated", rider);
  await mustFail(`select horsegpt.video_run_report($1, 'other')`, [row.log], /HG_OWN_ITEM/);
  await as("authenticated", other);
  await db.query(`select horsegpt.video_run_report($1, 'animal_welfare', 'Look at this')`, [row.log]);
  await mustFail(`select * from horsegpt.admin_video_reports()`, [], /HG_ADMIN_ONLY/);
  await mustFail(`select * from horsegpt.admin_video_runs_hidden()`, [], /HG_ADMIN_ONLY/);
  await as("authenticated", boss);
  const rep = await one(`select * from horsegpt.admin_video_reports()`);
  await mustFail(`select horsegpt.admin_video_report_close($1, true, ' ')`, [rep.id], /HG_REASON_NEEDED/);
  await db.query(`select horsegpt.admin_video_report_close($1, true, 'Unsafe riding')`, [rep.id]);
  assert(!(await sees(other, row.log)) && !(await file(other, row.path)), "down for members");
  assert(await sees(rider, row.log), "the rider still sees it");
  assert((await count(`select count(*) n from horsegpt.notifications where kind = 'video_hidden'`)) === 1, "and was told");
  await as("authenticated", boss);
  assert((await one(`select * from horsegpt.admin_video_runs_hidden()`)).log_id === row.log, "on the staff list of runs taken down");
  await db.query(`select horsegpt.admin_video_run_unhide($1, 'Checked again')`, [row.log]);
  assert((await count(`select count(*) n from horsegpt.admin_video_runs_hidden()`)) === 0, "and off it again");
  assert(await sees(other, row.log), "back up");
});

await finish();
