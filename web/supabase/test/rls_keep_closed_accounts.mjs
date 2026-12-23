// Closed accounts are kept (rule DATA-1): the nightly job removes nobody unless the owner's setting is on.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_keep_closed_accounts.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { assert, member } from "./harness/uploads-helpers.mjs";

async function closedMember() {
  const id = await member();
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set status = 'closed', closed_at = now() - interval '91 days', reactivate_until = now() - interval '1 day' where user_id = $1`, [id]);
  return id;
}
const purge = async () => (await db.query(`select horsegpt.service_purge_closed_accounts() n`)).rows[0].n;
const kept = async (id) => (await db.query(`select 1 from auth.users where id = $1`, [id])).rowCount === 1;

await check("a closed account is kept after its window ends", async () => {
  const id = await closedMember();
  assert((await purge()) === 0 && (await kept(id)), "it was removed");
});
await check("it is also kept when the setting row is missing", async () => {
  const id = await closedMember();
  await db.query(`delete from horsegpt.system_settings where key = 'delete_closed_accounts'`);
  assert((await purge()) === 0 && (await kept(id)), "it was removed");
});
await check("the job works only once the owner turns the setting on", async () => {
  const id = await closedMember();
  await db.query(`update horsegpt.system_settings set value = 'true'::jsonb where key = 'delete_closed_accounts'`);
  assert((await purge()) === 1 && !(await kept(id)), "the setting did nothing");
});
await finish();
