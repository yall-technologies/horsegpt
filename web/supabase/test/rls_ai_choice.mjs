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
  assert((await one("select string_agg(value #>> '{}', ',') from horsegpt.system_settings where key like 'ai\\_use\\_%'")) === Array(7).fill("own_first").join(), "a job starts another way");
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
  // No way of writing a known AI company's address gets it in, through the account's place or by moving the address later.
  for (const url of ["https://ollama.com.", "https://ollama.com?x", "https://ollama.com#x", "https://ollama%2ecom/v1", "https://ollama.com\\v1", "https://api.openai.com/v1", "https://api.anthropic.com"]) {
    await asOwner();
    await db.query("update horsegpt.ai_accounts set base_url = $2 where id = $1", [sub, url]);
    await as("authenticated", boss);
    await refused(PLACE, [sub, "own"], "23514");
  }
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
    // The give-up clock of one an AI stumbled on before stands still while it waits: it is kept, moved on by the wait.
    await db.query("update horsegpt.extraction_jobs set run_after = now(), ai_down_since = now() - interval '90 hours' where upload_id = $1", [up]);
    const job = await claim();
    await as("service_role", null);
    assert(await one("select horsegpt.extraction_wait($1)", [job.job_id]), "not put back");
    assert(!(await one("select horsegpt.extraction_wait($1)", [job.job_id])), "put back twice");
    await asOwner();
    const row = (await db.query("select j.status, j.attempts, j.ai_down_since = now() - interval '89 hours 30 minutes' as clock, j.run_after > now() + interval '25 minutes' as rests, u.status as file from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id where u.id = $1", [up])).rows[0];
    assert(row.status === "queued" && row.attempts === 0 && row.clock && row.rests && row.file === "queued", JSON.stringify(row));
  }
  for (const role of ["authenticated", "anon"]) {
    await as(role, role === "anon" ? null : uid);
    await refused("select horsegpt.extraction_wait(gen_random_uuid())", [], "42501");
  }
});

await check("our own computers and their models are named by an admin, never a known AI company or a cloud model", async () => {
  const set = "select horsegpt.admin_set_setting($1, $2::jsonb, 'testing the names')";
  await as("authenticated", await admin());
  for (const v of ["ollama.com", "ai.example.com, api.openai.com", "ollama.com.", "https://ai.example.com"]) await refused(set, ["ai_own_hosts", JSON.stringify(v)], "23514");
  for (const v of ["big:120b-cloud", "ok:7b, big:cloud, other"]) await refused(set, ["ai_own_models", JSON.stringify(v)], "23514");
  await db.query(set, ["ai_own_hosts", '"ai.example.com, 10.example.com"']);
  await db.query(set, ["ai_own_models", '"gemma4:31b, cloudy:7b"']);
  await db.query(set, ["ai_own_hosts", '"none"']);
});

await check("a paper that failed goes back in line when read again; only the owner's, once, and one already read isn't promised", async () => {
  const [uid, other] = [await member(), await member()];
  await clearQueue();
  const [failed, done, theirs] = [await addUpload(uid), await addUpload(uid), await addUpload(other)];
  await asOwner();
  await db.query("update horsegpt.extraction_jobs set status = 'failed' where upload_id = any($1)", [[failed, done, theirs]]);
  await db.query("update horsegpt.uploads set status = case when id = $1 then 'needs_review' else 'failed' end where id = any($2)", [done, [failed, done, theirs]]);
  await as("service_role", null);
  const again = () => one("select horsegpt.upload_read_again($1, $2)", [uid, [failed, done, theirs]]);
  assert((await again()) === 1, "not one in line");
  assert((await again()) === 1, "put in line twice");
  await asOwner();
  assert((await one("select string_agg(status, ',' order by status) from horsegpt.uploads where id = any($1)", [[failed, done, theirs]])) === "failed,needs_review,queued", "wrong files moved");
  const job = await claim();
  assert(job.upload_id === failed, "not read next");
  await as("authenticated", uid);
  await refused("select horsegpt.upload_read_again($1, $2)", [uid, [failed]], "42501");
});

await check("a question or AI use no AI was there for is given back, up to the minute limit, and never by the member", async () => {
  const uid = await member();
  await as("authenticated", uid);
  const chat = await one("select horsegpt.chat_new('Sample')");
  const asked = async () => { await as("authenticated", uid); return one("select used_today from horsegpt.chat_limits()"); };
  const back = async (what) => { await as("service_role", null); return one("select horsegpt.ai_use_give_back($1, $2)", [uid, what]); };
  await db.query("select horsegpt.chat_add_message($1, 'user', 'Sample question')", [chat]);
  assert((await asked()) === 1, "not counted");
  assert((await back("question")) === true && (await asked()) === 0, "not given back");
  assert((await back("question")) === false, "gave back what wasn't counted");
  await as("authenticated", uid);
  assert((await one("select horsegpt.ai_reader_use()")) === "ok", "no use");
  assert((await back("reader")) === true, "use not given back");
  await asOwner();
  assert((await one("select count(*)::int from horsegpt_lockbox.rate_hits where bucket = 'ai_reader' and key_hash = encode(extensions.digest($1, 'sha256'), 'hex')", [uid])) === 0, "still counted");
  await db.query("update horsegpt.system_settings set value = '3'::jsonb where key = 'chat_per_minute_limit'"); // three already asked for above
  await as("authenticated", uid);
  await db.query("select horsegpt.chat_add_message($1, 'user', 'Again')", [chat]);
  assert((await back("question")) === false && (await asked()) === 1, "gave back past the minute limit");
  await as("authenticated", uid);
  await refused("select horsegpt.ai_use_give_back($1, 'question')", [uid], "42501");
});

await check("a paper waiting for an AI isn't late work; one nobody looks at is", async () => {
  const uid = await member();
  await clearQueue();
  const up = await addUpload(uid);
  const since = async () => { await asOwner(); return one("select waiting_since from horsegpt.job_work_left() where job_name = 'paper-reading'"); };
  await asOwner();
  await db.query("update horsegpt.extraction_jobs set created_at = now() - interval '2 days' where upload_id = $1", [up]);
  assert(await since(), "a paper nobody took isn't late");
  const job = await claim();
  await as("service_role", null);
  await db.query("select horsegpt.extraction_wait($1)", [job.job_id]);
  assert((await since()) === null, "a waiting paper counts as late");
  await db.query("update horsegpt.extraction_jobs set run_after = now() - interval '1 day' where upload_id = $1", [up]);
  assert(await since(), "a reader that stopped looking isn't noticed");
});

await finish();
