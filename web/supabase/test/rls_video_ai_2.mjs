// Database tests for filmed runs: saving, crossings, the official time, comments, lists and event clips (migrations 20261226235200 to 235400).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_video_ai_2.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, admin } from "./harness/profiles_social-helpers.mjs";
import { cards, coach, file, follow, grown, horse, minor, save, saveRow, sees } from "./harness/video_ai-helpers.mjs";

const MARK = `select horsegpt.video_mark_set($1, 'nose', $2, $3)`;
const run = async (log) => (await one(`select horsegpt.video_run_get($1) r`, [log])).r;
const flag = async (key, on) => {
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
};

await check("a phone sending the same run twice saves it once, and another member's horse is refused", async () => {
  await asOwner();
  const [rider, other] = [await grown(), await grown()];
  const theirs = await horse(other);
  const ref = randomUUID();
  const first = await save(rider, { client_ref: ref });
  assert((await save(rider, { client_ref: ref })) === first, "same run back");
  assert((await count(`select count(*) n from horsegpt.video_runs`)) === 1, "one run");
  await mustFail(`select horsegpt.video_run_save(jsonb_build_object('video_path', $1::text, 'animal', $2::text, 'video_ms', 1, 'start_ms', 0, 'finish_ms', 1))`,
    [`${rider}/video/${randomUUID()}.mp4`, theirs], /HG_NOT_YOUR_HORSE/);
  await mustFail(`insert into horsegpt.video_runs (log_id, owner_id, audience, run_on) values ($1, $2, 'everyone', current_date)`, [first, rider], /permission denied/);
  await mustFail(`update horsegpt.video_runs set audience = 'everyone'`, [], /permission denied/);
});

await check("moving a crossing changes the time and the splits, and keeps who moved it", async () => {
  await asOwner();
  const [rider, trainer, other] = [await grown(), await grown(), await grown()];
  const log = await save(rider);
  await as("authenticated", rider);
  for (const [spot, at] of [["start", 1000], ["b1", 5000], ["b2", 9000], ["b3", 13000], ["finish", 18000]]) await db.query(MARK, [log, spot, at]);
  let r = await run(log);
  assert(JSON.stringify(r.splits_ms) === "[4000,4000,4000,5000]", JSON.stringify(r.splits_ms));
  await as("authenticated", other);
  await mustFail(MARK, [log, "finish", 17000], /HG_NOT_FOUND/);
  await coach(rider, trainer, log);
  await as("authenticated", trainer);
  await db.query(MARK, [log, "finish", 17500]);
  r = await run(log);
  assert(r.video_ms === 16500 && r.best_ms === 16500, `${r.video_ms}`);
  await as("authenticated", rider);
  await mustFail(MARK, [log, "finish", 500], /HG_ORDER/);
  await mustFail(MARK, [log, "start", null], /HG_NEEDS_MARK/);
  assert((await count(`select count(*) n from horsegpt.video_mark_edits where by_user = $1`, [trainer])) === 1, "the change is kept");
  assert((await one(`select run_time_ms t from horsegpt.training_logs where id = $1`, [log])).t === 16500, "the log follows");
});

await check("the official time wins over the video, and can be taken off", async () => {
  await asOwner();
  const [rider, other] = [await grown(), await grown()];
  const log = await save(rider);
  await as("authenticated", other);
  await mustFail(`select horsegpt.video_run_official($1, 'typed', null, 16900)`, [log], /HG_NOT_FOUND/);
  await as("authenticated", rider);
  await db.query(`select horsegpt.video_run_official($1, 'typed', null, 16900)`, [log]);
  let r = await run(log);
  assert(r.best_ms === 16900 && r.video_ms === 17000, "official first, video kept");
  await mustFail(`select horsegpt.video_run_official($1, 'typed', null, 0)`, [log], /HG_BAD_TIME/);
  await mustFail(`select horsegpt.video_run_official($1, 'saved_result', $2)`, [log, randomUUID()], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.video_run_official($1, 'none')`, [log]);
  r = await run(log);
  assert(r.best_ms === 17000 && r.official_ms === null, "back to the video");
});

await check("comments: anybody who sees a public run may comment and answer; a voice note is the writer's own, and closes with the run", async () => {
  await asOwner();
  const [rider, fan] = [await grown(), await grown()];
  const log = await save(rider);
  const add = `insert into horsegpt.video_comments (training_log_id, body, parent_id, voice_path, voice_ms) values ($1, $2, $3, $4, $5) returning id`;
  await as("authenticated", fan);
  const c = await one(add, [log, "Nice first barrel", null, null, null]);
  await as("authenticated", rider);
  const voice = `${rider}/voice/${randomUUID()}.webm`;
  const reply = await one(add, [log, "Voice note", c.id, voice, 4000]);
  await mustFail(add, [log, "Deep", reply.id, null, null], /HG_BAD_REPLY/);
  await mustFail(add, [log, "Theirs", null, `${fan}/voice/a.webm`, 4000], /HG_NOT_YOURS/);
  await mustFail(add, [log, "Long", null, voice, 9999999], /HG_TOO_LONG|check constraint/);
  assert(await file(fan, voice), "the fan can hear it");
  await asOwner();
  assert((await count(`select count(*) n from horsegpt.notifications where user_id = $1 and title like '%answered you%' and link = '/video/' || $2`, [fan, log])) === 1, "told about the answer");
  await as("authenticated", rider);
  await db.query(`select horsegpt.video_run_audience($1, 'only_me')`, [log]);
  assert(!(await file(fan, voice)), "closed with the run");
  await as("authenticated", fan);
  await mustFail(add, [log, "Still here?", null, null, null], /row-level security/);
});

await check("an adult and a young rider can't talk under a run that isn't public without a parent", async () => {
  await asOwner();
  const [adult, teen] = [await grown(), await minor(15)];
  const log = await save(teen, { audience: "followers" });
  await follow(adult, teen);
  assert(await sees(adult, log), "the follower sees it");
  await as("authenticated", adult);
  await mustFail(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'hi')`, [log], /row-level security/);
});

await check("lists: following, one horse, search by tag and horse name; the board shows only public runs and once per rider and horse", async () => {
  await asOwner();
  const [rider, fan] = [await grown(), await grown()];
  const animal = await horse(rider, "Sample Comet", { sire: "Sample Sire" });
  await save(rider, { animal, arena: "Sample Arena", tags: ["Slick ground"], video_ms: 17000 });
  await save(rider, { animal, arena: "Sample Arena", video_ms: 16500, start_ms: 0, finish_ms: 16500 });
  await save(rider, { animal, arena: "Sample Arena", audience: "only_me", video_ms: 15000, start_ms: 0, finish_ms: 15000 });
  assert((await cards(fan, "following")).length === 0, "follows nobody");
  await follow(fan, rider);
  assert((await cards(fan, "following")).length === 2, "two open runs");
  assert((await cards(fan, "everyone", { words: "comet" })).length === 2, "by horse name");
  assert((await cards(rider, "mine", { tag: "Slick ground" })).length === 1, "by tag");
  await as("authenticated", fan);
  const board = (await db.query(`select c.* from horsegpt.video_run_cards(array(select horsegpt.video_board('sample arena', 'barrels'))) c`)).rows;
  assert(board.length === 1 && board[0].best_ms === 16500, JSON.stringify(board));
});

await check("event clips: off for members until the switch; permission proof first; names that match are theirs, others wait for staff", async () => {
  await asOwner();
  const [boss, rider, other] = [await admin(), await grown(), await grown()];
  const mine = await horse(rider, "Sample Rocket");
  const theirs = await horse(other, "Sample Wind");
  const { name } = await one(`select first_name || ' ' || last_name as name from horsegpt.accounts where user_id = $1`, [rider]);
  await as("authenticated", rider);
  await mustFail(`select horsegpt.admin_video_source_save(null, '{}', 'x')`, [], /HG_ADMIN_ONLY/);
  await as("authenticated", boss);
  const SAVE = `select horsegpt.admin_video_source_save(null, $1::jsonb, 'Test') id`;
  const facts = { event_name: "Sample Classic", stream_url: "https://video.example.test/a.mp4", enabled: true };
  await mustFail(SAVE, [JSON.stringify(facts)], /HG_PROOF_NEEDED/);
  const { id } = await one(SAVE, [JSON.stringify({ ...facts, permission_proof: "Email from the event office" })]);
  const source = await one(`select * from horsegpt.admin_video_sources() where id = $1`, [id]);
  assert(source.claim_fee_cents === null && source.ad_fee_percent === null, "an empty fee reads back empty, so saving again keeps the app's setting");
  await db.query(`select horsegpt.admin_video_clips_cut($1, $2::jsonb, 'Draw order')`, [id, JSON.stringify([
    { draw_no: 1, horse: "Sample Rocket", rider: name, start_s: 10 }, { draw_no: 2, horse: "Somebody Else", rider: "Pat Sample", start_s: 70 }])]);
  await as("authenticated", rider);
  assert((await db.query(`select * from horsegpt.video_clip_list()`)).rowCount === 0, "off");
  await flag("video_event_clips", true);
  await as("authenticated", rider);
  const clips = (await db.query(`select * from horsegpt.video_clip_list()`)).rows;
  assert(clips.length === 2, "two clips");
  await mustFail(`select horsegpt.video_clip_claim($1, $2)`, [clips[0].id, theirs], /HG_NOT_YOUR_HORSE/);
  assert((await one(`select horsegpt.video_clip_claim($1, $2) s`, [clips[0].id, mine])).s === "claimed", "names match");
  await as("authenticated", other);
  assert((await one(`select horsegpt.video_clip_claim($1, $2) s`, [clips[1].id, theirs])).s === "waiting", "staff looks");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_video_claim_answer($1, false, 'The names are not yours')`, [clips[1].id]);
  await asOwner();
  await db.query(`update horsegpt.video_event_sources set claim_fee_cents = 500`);
  await as("authenticated", other);
  await mustFail(`select horsegpt.video_clip_claim($1, $2)`, [clips[1].id, theirs], /HG_PAID_CLIP/);
});

await check("staff: a video model runs only with its licence cleared and a written proof", async () => {
  await asOwner();
  const [boss, rider] = [await admin(), await grown()];
  await as("authenticated", boss);
  const models = (await db.query(`select * from horsegpt.admin_video_models()`)).rows;
  const shut = models.find((m) => !m.cleared);
  const SET = `select horsegpt.admin_video_model_set($1, $2, $3, $4, $5, 'Test')`;
  await mustFail(SET, [shut.id, shut.licence, "", true, true], /HG_PROOF_NEEDED/);
  await mustFail(SET, [shut.id, shut.licence, "", false, true], /HG_NOT_CLEARED/);
  await as("authenticated", rider);
  await mustFail(SET, [shut.id, shut.licence, "x", true, true], /HG_ADMIN_ONLY/);
  assert((await one(`select horsegpt.video_model_ok($1) ok`, [shut.key])).ok === false, "stays off");
  assert((await one(`select horsegpt.video_model_ok('yolox_tiny') ok`)).ok === true, "the cleared one runs");
});

await check("staff: a pattern turned off leaves the members' list and stays on the staff list", async () => {
  await asOwner();
  const [boss, rider] = [await admin(), await grown()];
  await as("authenticated", boss);
  const p = await one(`select * from horsegpt.admin_video_patterns() where key = 'barrels'`);
  await db.query(`select horsegpt.admin_video_pattern_save($1, $2, $3, $4::jsonb, false, $5, 'Test')`, [p.key, p.name, p.turn_word, JSON.stringify(p.sizes), p.sort]);
  assert((await one(`select active from horsegpt.admin_video_patterns() where key = 'barrels'`)).active === false, "staff still see it");
  await as("authenticated", rider);
  assert((await db.query(`select 1 from horsegpt.video_patterns where key = 'barrels'`)).rowCount === 0, "members don't");
  await mustFail(`select * from horsegpt.admin_video_patterns()`, [], /HG_ADMIN_ONLY/);
});

await check("AI notes are saved only when the switch is on, and only on a run of yours", async () => {
  await asOwner();
  const [rider, other] = [await grown(), await grown()];
  const { log } = await saveRow(rider);
  const NOTE = `select horsegpt.video_note_save($1, 'notes', null, null, '{"summary":"ok"}', 'mock')`;
  await as("authenticated", rider);
  await mustFail(NOTE, [log], /HG_OFF/);
  await flag("video_ai_notes", true);
  await as("authenticated", other);
  await mustFail(NOTE, [log], /HG_NOT_FOUND/);
  await as("authenticated", rider);
  await db.query(NOTE, [log]);
});

await finish();
