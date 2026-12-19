// My Horses W12 S23 (20261219147000_horsegpt_my_horses_media.sql): photos and videos on a horse. Add records level can
// add, Can edit sets the cover, the adder or an editor takes one down, and a horse kept to its team hides its media
// (and its videos in storage) from other members.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_media.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function horse(owner, visibility) {
  await as("authenticated", owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Test Media Horse', $1) returning id`, [visibility])).id;
}
const add = (h, kind, path) => one(`select horsegpt.horse_media_add($1, $2, $3, null, null) id`, [h, kind, path]).then((r) => r.id);

await check("add records can add; others and wrong folders are refused; cover needs Can edit", async () => {
  const [a, rider, x] = [await member(), await member(), await member()];
  const h = await horse(a, "members");
  await asOwner();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, level, status) values ($1, $2, 'rider', 'add_records', 'active')`, [h, rider]);
  await as("authenticated", rider);
  const p = await add(h, "photo", `${rider}/horses/${h}-p1.jpg`);
  await mustFail(`select horsegpt.horse_media_add($1, 'photo', $2, null, null)`, [h, `${a}/horses/${h}-p2.jpg`], /HG_BAD_MEDIA/);
  await mustFail(`select horsegpt.horse_media_set($1, 'cover')`, [p], /HG_NOT_EDITOR/);
  await as("authenticated", x);
  await mustFail(`select horsegpt.horse_media_add($1, 'photo', $2, null, null)`, [h, `${x}/horses/${h}-p3.jpg`], /HG_NOT_EDITOR/);
  await mustFail(`select horsegpt.horse_media_set($1, 'remove')`, [p], /HG_NOT_EDITOR/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.horse_media_set($1, 'cover')`, [p], /HG_COPY_FIRST/);
  const copy = `${a}/horses/${h}-cover.jpg`;
  await asOwner();
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('photos', $1, $2)`, [copy, a]);
  await as("authenticated", a);
  await db.query(`select horsegpt.horse_media_set($1, 'cover', $2)`, [p, copy]);
  assert((await one(`select photo_path from horsegpt.animals where id = $1`, [h])).photo_path === copy, "cover not set");
  await as("authenticated", rider);
  await db.query(`select horsegpt.horse_media_set($1, 'remove')`, [p]);
  assert((await db.query(`select 1 from horsegpt.horse_media where id = $1`, [p])).rows.length === 0, "removed photo still shows");
});

await check("a team-only horse's photos and videos stay with its team, in the table and in storage", async () => {
  const [a, x] = [await member(), await member()];
  const h = await horse(a, "team");
  await as("authenticated", a);
  const path = `${a}/horses/${h}-v1.mp4`;
  await add(h, "video", path);
  await asOwner();
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('records', $1, $2)`, [path, a]);
  await as("authenticated", x);
  assert((await db.query(`select 1 from horsegpt.horse_media where animal_id = $1`, [h])).rows.length === 0, "stranger saw the media row");
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records' and name = $1`, [path])).rows.length === 0, "stranger saw the video");
  await asOwner();
  const y = await newMember();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, level, status) values ($1, $2, 'trainer', 'view', 'active')`, [h, y]);
  await as("authenticated", y);
  assert((await db.query(`select 1 from storage.objects where bucket_id = 'records' and name = $1`, [path])).rows.length === 1, "team member can't play the video");
});

await finish();
