// Database tests: a block holds under a ride video, and a training log stays with its rider (migration 20261225139903).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ride_log_rules.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { member, one } from "./harness/profiles_social-helpers.mjs";

const ADD = `insert into horsegpt.video_comments (training_log_id, author_id, at_ms, body) values ($1, $2, 1000, 'nice turn')`;
const write = async (who, log) => { await as("authenticated", who); await db.query(ADD, [log, who]); };
const refused = async (who, log) => { await as("authenticated", who); await mustFail(ADD, [log, who], /row-level security/); };
const block = async (who, whom) => { await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [who, whom]); };
const unblock = async () => { await asOwner(); await db.query(`delete from horsegpt.blocks`); };

/** A horse, a rider it is shared with, and that rider's video of it. */
async function ride() {
  await asOwner();
  const [owner, rider, mate, other] = [await member(), await member(), await member(), await member()];
  await as("authenticated", owner);
  const horse = await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dash', 'members') returning id`);
  await asOwner();
  for (const who of [rider, mate, other]) await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'trainer', $3)`, [horse.id, who, owner]);
  await as("authenticated", rider);
  const log = await one(`insert into horsegpt.training_logs (kind, animal_id, video_path, source) values ('ride', $1, $2, 'manual') returning id`, [horse.id, `user/${rider}/coaching/a.mp4`]);
  return { owner, rider, mate, other, log: log.id };
}

await check("a block between the rider and somebody who shares the horse stops new comments, whoever made it, and ends with the block", async () => {
  const { owner, rider, mate, log } = await ride();
  await write(owner, log);
  for (const [a, b] of [[rider, owner], [owner, rider]]) {
    await block(a, b);
    await refused(owner, log);
    await write(mate, log);
    await write(rider, log);
    await unblock();
  }
  await write(owner, log);
});

await check("a block between two people who both share the horse changes nothing under the rider's video", async () => {
  const { other, mate, log } = await ride();
  await block(other, mate);
  await write(other, log);
  await write(mate, log);
});

await check("an invited coach comments as before, and not while blocked", async () => {
  const { rider, log } = await ride();
  await asOwner();
  const trainer = await member();
  const { member_no } = await one(`select member_no from horsegpt.accounts where user_id = $1`, [trainer]);
  await as("authenticated", rider);
  await db.query(`select horsegpt.coaching_share($1, $2, 'Have a look')`, [log, member_no]);
  await write(trainer, log);
  await block(rider, trainer);
  await refused(trainer, log);
});

await check("somebody the ride isn't shown to still can't comment, and the rule can't be asked while signed out", async () => {
  const { log } = await ride();
  await asOwner();
  await refused(await member(), log);
  await as("anon", null);
  await mustFail(`select horsegpt.video_comment_unblocked($1)`, [log], /permission denied/);
});

await check("somebody who may edit the horse changes the log but not whose it is, with or without a video", async () => {
  const { owner, rider, log } = await ride();
  await as("authenticated", rider);
  const plain = await one(`insert into horsegpt.training_logs (kind, animal_id, notes, source) select 'ride', animal_id, 'Sample', 'manual' from horsegpt.training_logs where id = $1 returning id`, [log]);
  await as("authenticated", owner);
  for (const id of [log, plain.id]) {
    await mustFail(`update horsegpt.training_logs set rider_id = $2 where id = $1`, [id, owner], /HG_NOT_YOURS/);
    const saved = await db.query(`update horsegpt.training_logs set how_it_went = 4, rider_id = rider_id where id = $1`, [id]);
    if (saved.rowCount !== 1) throw new Error("the rest of the log can't be changed");
  }
  await as("authenticated", rider);
  await mustFail(`update horsegpt.training_logs set rider_id = $2 where id = $1`, [log, owner], /HG_NOT_YOURS|row-level security/);
  const own = await db.query(`update horsegpt.training_logs set notes = 'Better today' where id = $1`, [log]);
  if (own.rowCount !== 1) throw new Error("the rider can't change their own log");
});

await finish();
