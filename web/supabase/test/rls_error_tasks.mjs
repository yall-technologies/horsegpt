// The same error many times is one task; members can report an error on their screen but never read the list.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const A = "aaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbb";
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const crash = async (n, print = A) => { await as("service_role", null); let id = null; for (let i = 0; i < n; i++) id = (await one(`select horsegpt.svc_error_note($1, 'page:horses', 'TypeError: x is not a function') t`, [print])).t; return id; };
const tasks = async () => { await asOwner(); return rows(`select id, message, ack_at from horsegpt.admin_alerts where kind = 'error_spike' order by created_at, period_key`); };
const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(value)]); };

await check("a spike of the same error opens one task, and its count keeps going up", async () => {
  assert((await crash(9)) === null && (await tasks()).length === 0, "nine is not a spike");
  const id = await crash(1);
  assert(id, "the tenth opens a task");
  assert((await crash(40)) === id, "later ones go to the same task");
  const t = await tasks();
  assert(t.length === 1 && t[0].message.includes("50 times"), JSON.stringify(t));
});

await check("two different errors are two tasks", async () => {
  await crash(10, A); await crash(10, B);
  assert((await tasks()).length === 2, "one each");
});

await check("errors spread out over a long time are not a spike", async () => {
  await crash(9);
  await asOwner();
  await db.query(`update horsegpt.app_errors set window_start = now() - interval '11 minutes'`);
  await crash(9);
  assert((await tasks()).length === 0, "nine, a pause, nine");
});

await check("a finished task stays finished until the error spikes again", async () => {
  const boss = await admin();
  const id = await crash(10);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_ack_alert($1)`, [id]);
  await crash(5);
  assert((await tasks()).length === 1, "five more is not a new spike");
  const next = await crash(5);
  const t = await tasks();
  assert(next && next !== id && t.length === 2 && t.filter((x) => !x.ack_at).length === 1, JSON.stringify(t));
});

await check("the Admin settings decide the limit, and 0 turns it off", async () => {
  await set("error_task_after", 3);
  assert(await crash(3), "three is enough now");
  await set("error_task_after", 0);
  assert((await crash(50, B)) === null, "off");
});

await check("a member can report an error on their screen, only so many an hour, and can't read any", async () => {
  await set("error_notes_per_hour", 2);
  const a = await member();
  await as("authenticated", a);
  for (let i = 0; i < 4; i++) await db.query(`select horsegpt.error_note($1, 'page:horses', 'Error: x')`, [A]);
  await mustFail(`select horsegpt.svc_error_note($1, 'page:horses', 'x')`, [A]);
  await mustFail(`select * from horsegpt.app_errors`);
  await crash(10, B);
  await as("authenticated", a);
  assert((await rows(`select id from horsegpt.admin_alerts`)).length === 0, "tasks are for admins");
  await asOwner();
  const r = await rows(`select * from horsegpt.app_errors where print = $1`, [A]);
  assert(Number(r[0].hits) === 2 && !JSON.stringify(r).includes(a), JSON.stringify(r));
  await as("anon", null);
  await mustFail(`select horsegpt.error_note($1, 'page:horses', 'x')`, [A]);
});

await check("an address with an id or an unknown code is refused", async () => {
  await as("service_role", null);
  await mustFail(`select horsegpt.svc_error_note($1, 'page:Someone Else', 'x')`, [A]);
  await mustFail(`select horsegpt.svc_error_note('short', 'page:horses', 'x')`);
});

await finish();
