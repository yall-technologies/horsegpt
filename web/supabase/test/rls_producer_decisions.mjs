// Staff's answer to "I run events" and "this event is mine": who may give it, what it opens, who is told and what is logged.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const ask = async (uid) => { await as("authenticated", uid); return (await one(`insert into horsegpt.producer_applications (org_name) values ('Dusty Boots Productions') returning id`)).id; };
const event = async (staff) => { await as("authenticated", staff); return (await one(`insert into horsegpt.events (name, slug, starts_on, status) values ('Spring Barrel Race', 'spring-' || gen_random_uuid(), current_date + 7, 'published') returning id`)).id; };
const told = async (uid) => { await asOwner(); return one(`select title, body, link from horsegpt.notifications where user_id = $1 order by created_at desc limit 1`, [uid]); };
const logged = async (action) => { await asOwner(); return one(`select actor, reason, after from horsegpt.audit_log where action = $1 order by id desc limit 1`, [action]); };

await check("approving a producer opens event tools, tells them and is logged", async () => {
  const [boss, uid] = [await admin(), await member()];
  const app = await ask(uid);
  await as("authenticated", uid);
  assert((await one(`select horsegpt.is_producer() ok`)).ok === false, "not before");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_producer($1, true, 'Called and checked')`, [app]);
  await as("authenticated", uid);
  assert((await one(`select horsegpt.is_producer() ok`)).ok === true, "producer now");
  const n = await told(uid);
  assert(n?.title === "You can run events now" && n.link === "/producer", JSON.stringify(n));
  const a = await logged("producer_decide");
  assert(a.actor === boss && a.reason === "Called and checked" && a.after.status === "approved", JSON.stringify(a));
});

await check("turning one down tells them why, and they can ask again", async () => {
  const [boss, uid] = [await admin(), await member()];
  const app = await ask(uid);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_producer($1, false, 'No website or phone')`, [app]);
  assert((await told(uid)).body === "No website or phone", "told why");
  await ask(uid);
});

await check("an approved event claim lets them run that event and no other", async () => {
  const [boss, uid] = [await admin(), await member()];
  const [mine, theirs] = [await event(boss), await event(boss)];
  await as("authenticated", uid);
  const claim = (await one(`select horsegpt.event_claim_submit($1, 'producer', null, 'I put this on') id`, [mine])).id;
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_event_claim($1, true, 'Matches the flyer')`, [claim]);
  await as("authenticated", uid);
  const can = await one(`select horsegpt.can_run_event($1) a, horsegpt.can_run_event($2) b`, [mine, theirs]);
  assert(can.a === true && can.b === false, JSON.stringify(can));
  assert((await told(uid)).title === "You now run Spring Barrel Race", "told");
  assert((await logged("event_claim_decide")).reason === "Matches the flyer", "logged");
});

await check("only staff can answer, and only once", async () => {
  const [boss, uid] = [await admin(), await member()];
  const app = await ask(uid);
  await mustFail(`select horsegpt.admin_decide_producer($1, true, 'me')`, [app], /Only an admin/);
  await as("anon");
  await mustFail(`select horsegpt.admin_decide_producer($1, true, 'me')`, [app], /permission denied/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_decide_producer($1, true, 'yes')`, [app]);
  await mustFail(`select horsegpt.admin_decide_producer($1, false, 'no')`, [app], /HG_NOT_PENDING/);
});

await finish();
