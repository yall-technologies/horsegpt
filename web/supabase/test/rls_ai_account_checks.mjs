// The timed look at the AI accounts: who may see it, when admins are told, and how often the site is woken.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_account_checks.mjs
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { admin, asOwner, assert, member } from "./harness/uploads-helpers.mjs";

const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] ?? {})[0];
const seen = (main, backup) => JSON.stringify([["main", "Main account", main], ["backup", "Backup account", backup]]
  .filter(([, , r]) => r).map(([ref, label, result]) => ({ ref, label, result, why: result === "ok" ? "Answers." : "Its payment is past due." })));
const look = (...r) => one("select horsegpt.svc_ai_accounts_checked($1::jsonb)", [seen(...r)]);
const told = async (uid) => (await db.query("select title, body, link from horsegpt.notifications where user_id = $1 and kind = 'ai_account' order by created_at, title", [uid])).rows;
const fresh = async () => { await asOwner(); await db.query("delete from horsegpt.ai_account_checks"); };

await check("only an admin can read the looks, and nobody signed in can save one or ask if it's time", async () => {
  await fresh();
  await look("ok", "ok");
  const boss = await admin(), uid = await member();
  await as("authenticated", boss);
  assert(Number(await one("select count(*) from horsegpt.ai_account_checks")) === 2, "an admin sees both");
  await as("authenticated", uid);
  assert(Number(await one("select count(*) from horsegpt.ai_account_checks")) === 0, "a member sees none");
  for (const who of [boss, uid]) for (const q of ["select horsegpt.svc_ai_accounts_checked('[]')", "select horsegpt.svc_ai_accounts_due()", "delete from horsegpt.ai_account_checks"]) {
    await as("authenticated", who);
    await db.query("savepoint s");
    const err = await db.query(q).then(() => null, (e) => e.code);
    await db.query("rollback to savepoint s");
    assert(err === "42501", `${q}: ${err}`);
  }
});

await check("one miss is quiet, the second tells every admin once, and a longer outage never repeats it", async () => {
  await fresh();
  const boss = await admin(), second = await admin(), uid = await member();
  assert(await look("ok", "timed_out") === "quiet", "one miss told someone");
  assert(await look("ok", "payment_due") === "down", "the second miss told nobody");
  for (let i = 0; i < 5; i++) assert(await look("ok", "payment_due") === "quiet", "told again");
  for (const who of [boss, second]) {
    const t = await told(who);
    assert(t.length === 1 && t[0].title === "An AI account stopped answering" && t[0].link === "/admin/ai-accounts", JSON.stringify(t));
    assert(t[0].body === "Backup account: Its payment is past due. Another account still answers members.", t[0].body);
  }
  assert((await told(uid)).length === 0, "a member was told");
});

await check("when the last account stops admins hear the AI stopped, and then that it answers again", async () => {
  await fresh();
  const boss = await admin();
  await look("no_credits", "ok"); await look("no_credits", "ok");
  await look("no_credits", "payment_due");
  assert(await look("no_credits", "payment_due") === "none", "all down was missed");
  assert(await one("select down_since is not null from horsegpt.ai_account_checks where ref = 'backup'"), "no start time");
  assert(await look("no_credits", "ok") === "back", "coming back was missed");
  assert(await look("no_credits", "ok") === "quiet", "coming back was told twice");
  const t = (await told(boss)).map((x) => x.title).sort();
  assert(t.join("|") === "An AI account stopped answering|The AI answers again|The AI has stopped answering", t.join("|"));
  assert(await one("select down_since is null and fails = 0 from horsegpt.ai_account_checks where ref = 'backup'"), "still marked down");
});

await check("both stopping at once is one notice, and a short miss that heals is none", async () => {
  await fresh();
  const boss = await admin();
  await look("failed", "failed"); await look("ok", "ok");
  assert((await told(boss)).length === 0, "a healed miss was told");
  await look("no_credits", "payment_due"); await look("no_credits", "payment_due");
  const t = await told(boss);
  assert(t.length === 1 && t[0].body.endsWith("Members get no AI answers until one account works."), JSON.stringify(t));
});

await check("an account taken away leaves the list, and a bad save is refused", async () => {
  await fresh();
  await look("ok", "ok"); await look("ok");
  assert(await one("select string_agg(ref, ',') from horsegpt.ai_account_checks") === "main", "the old account stayed");
  for (const bad of ["{}", '[{"ref":"main","label":"Main","result":"whatever","why":"x"}]']) {
    await db.query("savepoint s");
    const err = await db.query("select horsegpt.svc_ai_accounts_checked($1::jsonb)", [bad]).then(() => null, (e) => e.code);
    await db.query("rollback to savepoint s");
    assert(err, `saved ${bad}`);
  }
});

await check("it's time to look as often as Settings says, and 0 turns it off and forgets the old looks", async () => {
  await fresh();
  const due = () => one("select horsegpt.svc_ai_accounts_due()");
  const looked = (ago) => db.query("update horsegpt.ai_account_checks set checked_at = now() - $1::interval", [ago]);
  assert(await due() === true, "never looked, so it's time");
  await look("ok", "no_credits"); assert(await due() === false, "just looked");
  await looked("9 minutes"); assert(await due() === false, "too soon");
  await looked("9 minutes 50 seconds"); assert(await due() === true, "missed its time");
  await db.query("update horsegpt.system_settings set value = '0' where key = 'ai_check_minutes'");
  assert(await due() === false, "0 did not turn it off");
  assert(Number(await one("select count(*) from horsegpt.ai_account_checks")) === 0, "an old look passes for a new one");
});

await finish();
