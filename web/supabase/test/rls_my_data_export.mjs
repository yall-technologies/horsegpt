// My data: the download holds what the four apps keep about a member (20261225130400), and nothing of another member's.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_data_export.mjs
import { readdirSync, readFileSync } from "node:fs";
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/profiles_social-helpers.mjs";

const mine = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
// Kept once for everybody, not for a member.
const NOT_A_MEMBERS = ["result_questions", "standing_days", "email_start"];

await check("every table the four apps added is in the download", async () => {
  await asOwner();
  const { prosrc } = await one(`select prosrc from pg_proc where oid = 'horsegpt.my_data_export()'::regprocedure`);
  const dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => f >= "20261225100000" && f < "20261225139999")
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table if not exists horsegpt\w*\.(\w+)/g)].map((m) => m[1]));
  assert(tables.length > 35, `only ${tables.length} tables looked at`);
  const left = tables.filter((t) => !NOT_A_MEMBERS.includes(t) && !new RegExp(`\\b${t}\\b`).test(prosrc));
  assert(left.length === 0, `not in the download: ${left.join(", ")}`);
});

await check("a member gets their own rows, a horse's owner gets what others wrote on it, and a stranger gets neither", async () => {
  await asOwner();
  const [me, other, stranger] = [await member(), await member(), await member()];
  await as("authenticated", me);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`)).id;
  await db.query(`select horsegpt.horse_tag_save($1, true, 'No penicillin', '{}', '{}')`, [horse]);
  await asOwner();
  await db.query("set local session_replication_role = replica"); // its guard writes in whoever is signed in
  await db.query(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, current_date, 'other', 'First win', $2)`, [horse, other]);
  await db.query("set local session_replication_role = origin");
  await db.query(`insert into horsegpt.horse_dna_tests (animal_id, test, created_by) values ($1, 'HYPP', $2)`, [horse, me]);
  await db.query(`insert into horsegpt.cash_requests (asker_id, payer_id, amount_cents, note, idempotency_key, expires_at) values ($1, $2, 2500, 'Hay', gen_random_uuid()::text, now() + interval '1 day')`, [me, other]);
  await db.query(`insert into horsegpt.result_votes (user_id, run_key, says) values ($1, repeat('a', 64), 'right')`, [me]);
  const x = await mine(me);
  assert(x.horse_tags.length === 1 && x.horse_dna_tests.length === 1 && x.result_votes.length === 1, "the member's own rows are missing");
  assert(x.horse_milestones.length === 1, "what someone else wrote on my horse is missing");
  assert(x.money_requests.length === 1 && x.money_requests[0].amount_cents === 2500 && !("idempotency_key" in x.money_requests[0]), "the money request is wrong");
  const theirs = await mine(other);
  assert(theirs.money_requests.length === 1 && theirs.horse_milestones.length === 1, `the other side of a request, or what I wrote on someone's horse, is missing: ${theirs.money_requests.length}, ${theirs.horse_milestones.length}`);
  assert(theirs.horse_tags.length === 0 && theirs.horse_dna_tests.length === 0, "another member's tag or test is in the download");
  const none = await mine(stranger);
  for (const k of ["money_requests", "horse_tags", "horse_milestones", "horse_dna_tests", "result_votes"]) assert(none[k].length === 0, `a stranger's download has ${k}`);
});

await finish();
