// A Coggins and an event flyer that waited in line are filed by the reader (change file 20261226169930): only the server may do it,
// it is done once, as the member, with nothing made up, and each member's papers stay their own.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_papers_file_themselves.mjs
import { as, check, db, finish } from "./harness/rls-harness.mjs";
import { addUpload, asOwner, assert, claim, clearQueue, horse, member } from "./harness/uploads-helpers.mjs";

const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] ?? {})[0];
const row = async (q, p = []) => (await db.query(q, p)).rows[0];
const READ = { model: "sample", ms: 5, fields: [] };
const mark = async (uid, up, kind) => { await as("service_role", null); return one("select horsegpt.paper_to_file($1, $2, $3, 'America/Chicago')", [uid, up, kind]); };
const FILE_COGGINS = "select horsegpt.paper_file_coggins($1, $2, $3, $4, $5, 'Sample title', 'Sample body')";
const FILE_EVENT = "select horsegpt.paper_file_event($1, $2, $3, $4, $5, 'Sample title', 'Sample body')";
const fileCoggins = async (job, { tested = "2026-11-02", until = "2027-11-02", result = "negative" } = {}) => {
  await as("service_role", null);
  return one(FILE_COGGINS, [job, tested, until, result ? { result } : {}, READ]);
};
const EVENT = { name: "Sample Bash", slug: "sample-bash-1", kind: "jackpot", starts_on: "2027-04-17", ends_on: null, state: "TX" };
const fileEvent = async (job, event = EVENT) => {
  await as("service_role", null);
  return one(FILE_EVENT, [job, event, JSON.stringify([{ name: "Open 4D", entry_fee_cents: 5000, added_money_cents: 0 }]), JSON.stringify([{ kind: "stall", label: "Stall", price_cents: 3500 }]), READ]);
};
/** Someone else. Made with the test's own rights, since a signed-in member can't make an account. */
const stranger = async () => { await asOwner(); return member(); };
async function refused(run, words) {
  await db.query("savepoint s");
  const said = await run().then(() => null, (e) => e.message);
  await db.query("rollback to savepoint s");
  assert(said && words.test(said), `not refused: ${said}`);
}
/** A member's paper, marked and taken by the reader. */
async function taken(kind = "coggins") {
  await clearQueue();
  const uid = await member();
  const animal = kind === "coggins" ? await horse(uid) : null;
  const up = await addUpload(uid, { animal, kind });
  assert((await mark(uid, up, kind)) === true, "not in line");
  const job = await claim();
  assert(job.upload_id === up, "claimed another file");
  return { uid, animal, up, job: job.job_id };
}
const records = (animal) => one("select count(*)::int from horsegpt.care_records where animal_id = $1 and kind = 'coggins'", [animal]);
const told = (uid) => row("select category, title, link from horsegpt.notifications where user_id = $1 order by created_at desc limit 1", [uid]);

await check("only the server may mark a paper, file it or send it back; a member can't set the mark", async () => {
  const { uid, up, job } = await taken();
  for (const [role, id] of [["authenticated", uid], ["anon", null]]) {
    await as(role, id);
    await refused(() => db.query("select horsegpt.paper_to_file($1, $2, 'coggins')", [uid, up]), /permission denied/);
    await refused(() => db.query(FILE_COGGINS, [job, "2026-11-02", "2027-11-02", {}, READ]), /permission denied/);
    await refused(() => db.query(FILE_EVENT, [job, EVENT, "[]", "[]", READ]), /permission denied/);
    await refused(() => db.query("select horsegpt.paper_send_back($1, 'x', '{}', 'x')", [job]), /permission denied/);
    await refused(() => db.query("select horsegpt.paper_other_kind($1, 'x', 'x')", [job]), /permission denied/);
    await refused(() => db.query("select * from horsegpt.papers_untold()"), /permission denied/);
    await refused(() => db.query("update horsegpt.uploads set file_as = 'coggins' where id = $1", [up]), /permission denied/);
  }
});

await check("a paper is marked only for the member who added it, and a Coggins only when it is on a horse", async () => {
  const [mine, other] = [await member(), await member()];
  const up = await addUpload(mine);
  assert((await mark(other, up, "event_flyer")) === false, "another member marked it");
  assert((await mark(mine, up, "coggins")) === false, "a Coggins on no horse");
  assert((await mark(mine, up, "event_flyer")) === true, "a flyer wasn't marked");
  await asOwner();
  assert((await one("select count(*)::int from horsegpt.extraction_jobs where upload_id = $1", [up])) === 1, "a second place in line");
});

await check("a paper read before goes back in line, and a reader that has it already loses its turn", async () => {
  const { uid, up, job } = await taken("event_flyer");
  assert((await mark(uid, up, "event_flyer")) === true, "not marked again");
  await refused(() => fileEvent(job), /HG_JOB_NOT_RUNNING/);
  const next = await claim();
  assert(next.upload_id === up && next.job_id !== job && next.attempt === 1, "no fresh turn");
});

await check("a Coggins becomes one record, made by the member, with its dates, its paper, a calendar day and a notice", async () => {
  const { uid, animal, up, job } = await taken();
  const id = await fileCoggins(job);
  assert((await one("select coalesce(current_setting('request.jwt.claims', true), '')")).includes(uid) === false, "still acting as the member");
  await asOwner();
  const r = await row("select c.occurred_on::text tested, c.expires_on::text until, c.next_due_on::text due, c.created_by, c.details, u.file_path, u.status, u.file_as from horsegpt.care_records c, horsegpt.uploads u where c.id = $1 and u.id = $2", [id, up]);
  assert(r.tested === "2026-11-02" && r.until === "2027-11-02" && r.due === "2027-11-02" && r.created_by === uid, JSON.stringify(r));
  assert(r.details.result === "negative" && r.details.file_path === r.file_path, "details");
  assert(r.status === "saved" && r.file_as === null, "still marked");
  assert((await one("select (starts_at at time zone tz)::date::text from horsegpt.calendar_events where source_id = $1", [id])) === "2027-11-02", "the calendar day");
  assert((await told(uid)).link === `/horses/a-${animal}`, "no notice");
  await refused(() => fileCoggins(job), /HG_JOB_NOT_RUNNING/);
  await as("authenticated", uid);
  assert((await records(animal)) === 1, "the member doesn't see it");
  await as("authenticated", await stranger());
  assert((await records(animal)) === 0, "another member sees it");
});

await check("a result that isn't proven is left off, a positive warns as a safety notice, and bad dates are refused", async () => {
  const a = await taken();
  const id = await fileCoggins(a.job, { result: null });
  await asOwner();
  assert((await one("select details ? 'result' from horsegpt.care_records where id = $1", [id])) === false, "a result was made up");
  assert((await told(a.uid)).link.startsWith("/health/coggins"), "not asked to look");
  const b = await taken();
  await fileCoggins(b.job, { result: "positive" });
  await asOwner();
  assert((await told(b.uid)).category === "safety", "no warning");
  const c = await taken();
  for (const bad of [{ tested: null }, { until: null }, { tested: "2099-01-01", until: "2099-06-01" }, { until: "2026-11-02" }, { result: "maybe" }]) await refused(() => fileCoggins(c.job, bad), /HG_BAD_VALUE/);
});

await check("a test the member saved in the meantime isn't saved twice, but a positive is never dropped", async () => {
  for (const [result, count] of [["negative", 1], [null, 1], ["positive", 2]]) {
    const { uid, animal, job } = await taken();
    await as("authenticated", uid);
    await db.query("select horsegpt.care_record_add($1, 'travel', 'coggins', '2026-11-02', '{\"result\":\"negative\"}')", [animal]);
    await fileCoggins(job, { result });
    await asOwner();
    assert((await records(animal)) === count, `${result}: ${await records(animal)} records`);
  }
});

await check("a member who lost the horse or closed the account files nothing", async () => {
  const a = await taken();
  const buyer = await stranger();
  await db.query("select horsegpt._animal_do_transfer($1, $2, current_date, null)", [a.animal, buyer]); // the app's own change of owner
  await refused(() => fileCoggins(a.job), /HG_NOT_ALLOWED/);
  const b = await taken("event_flyer");
  await asOwner();
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)"); // as closing an account does
  await db.query("update horsegpt.accounts set status = 'closed' where user_id = $1", [b.uid]);
  await refused(() => fileEvent(b.job), /HG_NOT_ALLOWED/);
});

await check("a flyer becomes one draft only its member sees, and the same flyer again keeps it", async () => {
  const { uid, up, job } = await taken("event_flyer");
  const id = await fileEvent(job);
  await as("authenticated", uid);
  const e = await row("select status, starts_on::text, owner_id, flyer_path, (select count(*)::int from horsegpt.classes c where c.event_id = e.id) classes, (select count(*)::int from horsegpt.event_extras x where x.event_id = e.id) extras from horsegpt.events e where id = $1", [id]);
  assert(e.status === "draft" && e.starts_on === "2027-04-17" && e.owner_id === uid && e.classes === 1 && e.extras === 1 && e.flyer_path.startsWith(uid), JSON.stringify(e));
  await as("authenticated", await stranger());
  assert((await one("select count(*)::int from horsegpt.events where id = $1", [id])) === 0, "another member sees the draft");
  assert((await mark(uid, up, "event_flyer")) === true, "not marked again");
  const again = await claim();
  assert((await fileEvent(again.job_id, { ...EVENT, slug: "sample-bash-2" })) === id, "a second draft");
});

await check("a flyer with no first day is refused: no day is filled in", async () => {
  const { job } = await taken("event_flyer");
  await refused(() => fileEvent(job, { ...EVENT, starts_on: null }), /null value in column "starts_on"/);
});

await check("a paper that can't be filed is sent back with the reason, once read or after its last try", async () => {
  const back = async (job) => { await as("service_role", null); return one("select horsegpt.paper_send_back($1, 'Sample reason', $2, 'Sample title')", [job, READ]); };
  const a = await taken();
  assert((await back(a.job)) === true, "not sent back");
  await asOwner();
  const up = await row("select status, retake_tip, file_as from horsegpt.uploads where id = $1", [a.up]);
  assert(up.status === "needs_retake" && up.retake_tip === "Sample reason" && up.file_as === "coggins", JSON.stringify(up));
  assert((await records(a.animal)) === 0 && (await told(a.uid)).link.startsWith("/uploads/"), "filed, or not told");
  const b = await taken();
  await db.query("select horsegpt.extraction_fail($1, 'x', false)", [b.job]);
  assert((await back(b.job)) === true, "not told after the last try");
  await asOwner();
  assert((await one("select retake_tip from horsegpt.uploads where id = $1", [b.up])) === "Sample reason", "no reason kept");
});

const untold = async () => { await as("service_role", null); return (await db.query("select * from horsegpt.papers_untold()")).rows; };
/** The reader took it and never came back. The next look at the line ends its turn. */
const runOut = async (job, tries) => {
  await asOwner();
  await db.query(`update horsegpt.extraction_jobs set started_at = now() - interval '20 minutes', attempts = ${tries} where id = $1`, [job]);
  await claim();
};
await check("a read that runs out of time on its last try is told about once, and one more try files the paper", async () => {
  const { uid, animal, up, job } = await taken();
  await runOut(job, "max_attempts");
  const [late, ...more] = await untold();
  assert(late?.job_id === job && late.file_as === "coggins" && late.timed_out === true && !more.length, JSON.stringify([late, more]));
  const back = () => one("select horsegpt.paper_send_back($1, 'Sample reason', $2, 'Sample title')", [job, READ]);
  assert((await back()) === true && (await back()) === false, "not told once");
  assert((await untold()).length === 0, "told again on the next look");
  await asOwner();
  assert((await one("select count(*)::int from horsegpt.notifications where user_id = $1", [uid])) === 1 && (await told(uid)).link.startsWith("/uploads/"), "not one notice");
  await as("service_role", null);
  assert((await one("select horsegpt.upload_read_again($1, array[$2]::uuid[])", [await stranger(), up])) === 0, "another member put it back in line");
  await as("service_role", null);
  assert((await one("select horsegpt.upload_read_again($1, array[$2]::uuid[])", [uid, up])) === 1, "not back in line");
  assert((await untold()).length === 0, "told while it is in line");
  const again = await claim();
  assert(again.upload_id === up && again.attempt === 1, "no fresh turn");
  await fileCoggins(again.job_id);
  await asOwner();
  assert((await records(animal)) === 1, "not filed");
});

await check("a read that runs out of time with tries left goes back in line, and nobody is told", async () => {
  const { up, job } = await taken("event_flyer");
  await runOut(job, "1");
  await asOwner();
  assert((await one("select status from horsegpt.extraction_jobs where id = $1", [job])) !== "failed" && (await untold()).length === 0, "ended early");
  await asOwner();
  assert((await one("select file_as from horsegpt.uploads where id = $1", [up])) === "event_flyer", "lost its mark");
});

await check("a paper of another kind that runs out of time is told about too; a file the member never handed over as one is not", async () => {
  const { uid, job } = await taken();
  await db.query("select horsegpt.paper_other_kind($1, 'Sample title', 'Sample body')", [job]);
  await runOut(job, "max_attempts");
  const [late] = await untold();
  assert(late?.job_id === job && late.file_as === null, JSON.stringify(late));
  assert((await one("select horsegpt.paper_send_back($1, 'Sample reason', $2, 'Sample last')", [job, READ])) === true && (await untold()).length === 0, "not told");
  await asOwner();
  assert((await one("select count(*)::int from horsegpt.notifications where user_id = $1 and title = 'Sample last'", [uid])) === 1, "no notice");
  await clearQueue();
  const other = await stranger();
  await addUpload(other);
  await runOut((await claim()).job_id, "max_attempts");
  assert((await untold()).length === 0, "an ordinary upload was picked up");
});

await check("a paper of another kind loses its mark, keeps its turn, and its lines wait for the member, who is told", async () => {
  const { uid, animal, up, job } = await taken();
  await asOwner();
  await db.query("update horsegpt.uploads set title = 'Coggins' where id = $1", [up]);
  await as("service_role", null);
  const other = () => one("select horsegpt.paper_other_kind($1, 'Sample title', 'Sample body')", [job]);
  assert((await other()) === true && (await other()) === false, "not once");
  await refused(() => fileCoggins(job), /HG_JOB_NOT_RUNNING/);
  await db.query("select horsegpt.extraction_complete($1, $2)", [job, { ...READ, kind: "vet_bill", fields: [{ grp: "money", field: "total", label: "Total", value: "120" }] }]);
  await asOwner();
  const now = await row("select status, file_as, kind_hint, kind_detected, title from horsegpt.uploads where id = $1", [up]);
  assert(JSON.stringify(now) === JSON.stringify({ status: "needs_review", file_as: null, kind_hint: "other", kind_detected: "vet_bill", title: null }), JSON.stringify(now));
  assert((await records(animal)) === 0 && (await told(uid)).link.startsWith("/uploads/"), "filed, or not told");
});

await finish();
