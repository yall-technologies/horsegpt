// Connecting a teen to a parent (migration 20261226120500): the teen asks, the adult says yes, our team checks, and until then nothing opens.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_parent_links.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, admin, birthDate } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const teenAccount = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const handle = async (id) => { await asOwner(); return (await one(`select public_handle h from horsegpt.accounts where user_id = $1`, [id])).h; };
const people = async (on = true) => {
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = $1 where key = 'parent_links'`, [on]);
  return { teen: await teenAccount(), parent: await member(), other: await member(), staff: await admin() };
};
const ask = async (teen, adult) => { const h = await handle(adult); await as("authenticated", teen); await db.query(`select horsegpt.parent_ask($1)`, [h]); return (await one(`select id from horsegpt.my_parent_links() where not i_am_parent`)).id; };
const canRead = async (parent, teen) => { await as("authenticated", parent); return (await rows(`select * from horsegpt.guardian_my_teens() t where to_jsonb(t)::text like '%' || $1 || '%'`, [teen])).length === 1; };
const linked = async (teen) => { await asOwner(); return (await one(`select horsegpt.is_linked_parent(null, $1) l`, [teen])).l; };

await check("it starts off: nobody can ask, and nobody can answer", async () => {
  const { teen, parent } = await people(false);
  const h = await handle(parent);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.parent_ask($1)`, [h], /HG_OFF/);
  await as("authenticated", parent);
  await mustFail(`select horsegpt.parent_answer(gen_random_uuid(), true)`, [], /HG_OFF/);
});
await check("asking opens nothing, the adult's yes opens nothing, our team's yes does", async () => {
  const { teen, parent, staff } = await people();
  const id = await ask(teen, parent);
  assert(!(await canRead(parent, teen)) && !(await linked(teen)), "open after asking");
  await as("authenticated", parent);
  assert((await one(`select horsegpt.parent_answer($1, true) s`, [id])).s === "checking", "didn't go to our team");
  assert(!(await canRead(parent, teen)) && !(await linked(teen)), "open before our team checked");
  await as("authenticated", staff);
  const [row] = await rows(`select * from horsegpt.admin_parent_checks()`);
  assert(row.id === id && row.same_last_name === true, JSON.stringify(row));
  await mustFail(`select horsegpt.admin_parent_check($1, true, '')`, [id], /HG_REASON/);
  await db.query(`select horsegpt.admin_parent_check($1, true, 'Called them')`, [id]);
  assert((await canRead(parent, teen)) && (await linked(teen)), "not connected");
  await asOwner();
  assert((await rows(`select 1 from horsegpt.audit_log where action = 'parent_link_approved' and target_id = $1`, [id])).length === 1, "not in the log");
});
await check("only the asked adult can answer, only staff can approve, and never their own", async () => {
  const { teen, parent, other, staff } = await people();
  const id = await ask(teen, parent);
  for (const who of [teen, other]) {
    await as("authenticated", who);
    await mustFail(`select horsegpt.parent_answer($1, true)`, [id], /HG_ADULT_ONLY|HG_NOT_FOUND/);
    await mustFail(`select horsegpt.admin_parent_check($1, true, 'Because')`, [id], /Staff only/);
    await mustFail(`select * from horsegpt.admin_parent_checks()`, [], /Staff only/);
  }
  await asOwner();
  const mine = await ask(await teenAccount(), staff);
  await as("authenticated", staff);
  await db.query(`select horsegpt.parent_answer($1, true)`, [mine]);
  await mustFail(`select horsegpt.admin_parent_check($1, true, 'It is me')`, [mine], /HG_OWN_ITEM/);
  await mustFail(`select horsegpt.admin_parent_check($1, true, 'Too early')`, [id], /HG_NOT_FOUND/);
});
await check("a wrong name, another minor and somebody blocked all get the same answer", async () => {
  const { teen, other } = await people();
  const [friend, h] = [await handle(await teenAccount()), await handle(other)];
  await as("authenticated", other);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [teen]);
  await as("authenticated", teen);
  for (const name of ["nobody-by-this-name", friend, h]) await mustFail(`select horsegpt.parent_ask($1)`, [name], /HG_NOT_FOUND/);
  await as("authenticated", other);
  await mustFail(`select horsegpt.parent_ask($1)`, [friend], /HG_NOT_MINOR/);
});
await check("an ask can be taken back or turned down; a teen can't drop a linked parent alone, a parent can step away", async () => {
  const { teen, parent, other } = await people();
  await as("authenticated", teen);
  await db.query(`select horsegpt.parent_link_end($1)`, [await ask(teen, other)]);
  const id = await ask(teen, parent);
  await mustFail(`select horsegpt.parent_ask((select handle from horsegpt.my_parent_links() limit 1))`, [], /HG_ALREADY/);
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set accepted_at = now(), approved_at = now() where id = $1`, [id]);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.parent_link_end($1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", parent);
  await db.query(`select horsegpt.parent_link_end($1)`, [id]);
  assert(!(await linked(teen)), "still linked");
});
await check("asks are capped each day", async () => {
  const { teen } = await people();
  await db.query(`update horsegpt.system_settings set value = '2' where key = 'parent_asks_per_day'`);
  for (let i = 0; i < 2; i++) { const id = await ask(teen, await (await asOwner(), member())); await db.query(`select horsegpt.parent_link_end($1)`, [id]); }
  await asOwner();
  const h = await handle(await member());
  await as("authenticated", teen);
  await mustFail(`select horsegpt.parent_ask($1)`, [h], /HG_ASK_LIMIT/);
});
await finish();
