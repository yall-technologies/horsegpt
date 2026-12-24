// The waitlist: one place per person, real contacts only, read and answered by admins only, contacts never in the audit log.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

let n = 0;
const ask = async (contact) => { await as("service_role", null); return (await one(`select horsegpt.save_waitlist_lead($1, $2) h`, [contact, `house${String(++n).padStart(6, "0")}`])).h; };
const size = async () => { await asOwner(); return Number((await one(`select count(*) n from horsegpt.invite_waitlist`)).n); };

await check("asking twice keeps one place, and the answer looks the same", async () => {
  const before = await size();
  assert(/^house/.test(await ask("Rider.One@example.com")) && /^house/.test(await ask(" rider.one@example.com ")), "same answer");
  await ask("(405) 555-0142"); await ask("+1 405 555 0142");
  assert((await size()) === before + 2, "one email, one phone");
});

await check("things that aren't an email or phone number are refused", async () => {
  await as("service_role", null);
  for (const bad of ["hello", "a@b", "12345", "call me 4055550142", ""]) await mustFail(`select horsegpt.save_waitlist_lead('${bad}', 'house999999')`);
});

await check("only an admin reads the list and marks someone, with a reason kept in the log", async () => {
  await ask("rider.two@example.com");
  await as("authenticated", await member());
  await mustFail(`select * from horsegpt.admin_waitlist()`);
  await mustFail(`select horsegpt.admin_waitlist_set(gen_random_uuid(), 'invited', 'a good long reason')`);
  await mustFail(`select horsegpt.save_waitlist_lead('x@example.com', 'house888888')`);
  const boss = await member();
  await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [boss]);
  await as("authenticated", boss);
  const two = (await rows(`select * from horsegpt.admin_waitlist('waiting', 500)`)).find((r) => r.contact === "rider.two@example.com");
  assert(two, "the admin sees the contact");
  await mustFail(`select horsegpt.admin_waitlist_set('${two.id}', 'invited', 'x')`);
  await db.query(`select horsegpt.admin_waitlist_set($1, 'invited', 'Sent an invite by email')`, [two.id]);
  assert((await rows(`select * from horsegpt.admin_waitlist('invited', 500)`)).some((r) => r.id === two.id), "moved to invited");
  await asOwner();
  const log = await one(`select to_jsonb(a)::text t from horsegpt.audit_log a where a.target_id = $1`, [two.id]);
  assert(/waitlist.invited/.test(log.t) && !log.t.includes("rider.two"), "logged without the contact");
});

await finish();
