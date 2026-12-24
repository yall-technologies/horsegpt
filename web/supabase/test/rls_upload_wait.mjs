// The upload screens ask how long to wait for signal; Admin changes it, signed-out visitors get nothing.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave5_groups-helpers.mjs";

const wait = async () => (await one(`select horsegpt.upload_wait_minutes() n`)).n;

await check("a member's screen reads the wait and follows the setting; a visitor's can't", async () => {
  const m = await member();
  await as("authenticated", m);
  assert((await wait()) === 10, "10 minutes to start");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '25' where key = 'upload_wait_minutes'`);
  await as("authenticated", m);
  assert((await wait()) === 25, "the new value counts at once");
  await as("anon", null);
  await mustFail(`select horsegpt.upload_wait_minutes()`);
});

await finish();
