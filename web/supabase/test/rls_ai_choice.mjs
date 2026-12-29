// Which AI may do each kind of job (change file 20261226155500): cloud AI starts off, who can change it, what is refused,
// that each change is logged, and that a waiting paper keeps its tries however long it waits.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_choice.mjs
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { addUpload, admin, asOwner, assert, claim, clearQueue, member } from "./harness/uploads-helpers.mjs";

const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] ?? {})[0];
const PLACE = "select horsegpt.admin_set_ai_account_place($1, $2, 'testing where it runs')";
async function refused(q, p, code) {
  await db.query("savepoint s");
  const got = await db.query(q, p).then(() => null, (e) => e.code);
  await db.query("rollback to savepoint s");
  assert(got === code, `${q}: ${got}, not ${code}`);
}
async function account(url = "https://ai.example.test/v1") {
  await asOwner();
  return one("insert into horsegpt.ai_accounts (label, kind, base_url, share_of_traffic) values ('Sample ' || $1, 'ollama', $1, 100) returning id", [url]);
}

await check("cloud AI starts off, every job starts with our own computers first, and an account starts as cloud", async () => {
  assert((await one("select enabled from horsegpt.feature_flags where key = 'cloud_ai'")) === false, "cloud AI is on");
  assert((await one("select string_agg(value #>> '{}', ',') from horsegpt.system_settings where key like 'ai\\_use\\_%'")) === Array(6).fill("own_first").join(), "a job starts another way");
  assert((await one("select runs_on from horsegpt.ai_accounts where id = $1", [await account()])) === "cloud", "a new account counts as our own");
});

await check("only an admin changes a job's AI, only to a real choice, and it is logged", async () => {
  const set = "select horsegpt.admin_set_setting('ai_use_papers', $1::jsonb, 'testing the choice')";
  const [someone, boss] = [await member(), await admin()];
  await as("authenticated", someone);
  await db.query("savepoint m");
  const said = await db.query(set, ['"cloud"']).then(() => null, (e) => e.message);
  await db.query("rollback to savepoint m");
  assert(said, "a member changed it");
  await as("authenticated", boss);
  await refused(set, ['"anything"'], "23514");
  await db.query(set, ['"off"']);
  await asOwner();
  assert((await one("select value #>> '{}' from horsegpt.system_settings where key = 'ai_use_papers'")) === "off", "not saved");
  assert((await one("select count(*)::int from horsegpt.audit_log where actor = $1", [boss])) === 1, "not logged once");
});

await check("only an admin says where an account runs; ollama.com is never our own computer; each change is logged once", async () => {
  const id = await account();
  const cloud = await account("https://ollama.com/v1");
  const sub = await account("https://api.OLLAMA.com");
  const [someone, boss] = [await member(), await admin()];
  for (const [role, uid] of [["authenticated", someone], ["anon", null]]) {
    await as(role, uid);
    await db.query("savepoint s");
    const said = await db.query(PLACE, [id, "own"]).then(() => null, (e) => e.message);
    await db.query("rollback to savepoint s");
    assert(said, `${role} changed it`);
  }
  await as("authenticated", boss);
  await refused(PLACE, [cloud, "own"], "23514");
  await refused(PLACE, [sub, "own"], "23514");
  await refused(PLACE, [id, "elsewhere"], "23514");
  await refused(PLACE, ["00000000-0000-4000-8000-000000000000", "own"], "P0002");
  await db.query(PLACE, [id, "own"]);
  await db.query(PLACE, [id, "own"]);
  await asOwner();
  assert((await one("select runs_on from horsegpt.ai_accounts where id = $1", [id])) === "own", "not saved");
  assert((await one("select count(*)::int from horsegpt.audit_log where actor = $1 and action = 'ai_account.place'", [boss])) === 1, "not logged once");
});

await check("a paper with no AI to read it goes back in line with its try, and never runs out however long it waits", async () => {
  const uid = await admin();
  await clearQueue();
  const up = await addUpload(uid);
  await asOwner();
  for (let i = 0; i < 5; i += 1) {
    // Even one an AI stumbled on for longer than the give-up time starts that clock over.
    await db.query("update horsegpt.extraction_jobs set run_after = now(), ai_down_since = now() - interval '90 hours' where upload_id = $1", [up]);
    const job = await claim();
    await as("service_role", null);
    assert(await one("select horsegpt.extraction_wait($1)", [job.job_id]), "not put back");
    assert(!(await one("select horsegpt.extraction_wait($1)", [job.job_id])), "put back twice");
    await asOwner();
    const row = (await db.query("select j.status, j.attempts, j.ai_down_since, j.run_after > now() + interval '25 minutes' as rests, u.status as file from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id where u.id = $1", [up])).rows[0];
    assert(row.status === "queued" && row.attempts === 0 && row.ai_down_since === null && row.rests && row.file === "queued", JSON.stringify(row));
  }
  for (const role of ["authenticated", "anon"]) {
    await as(role, role === "anon" ? null : uid);
    await refused("select horsegpt.extraction_wait(gen_random_uuid())", [], "42501");
  }
});

await finish();
