// Row security for 20261226169990 (one-horse lookup): the new lookup must answer exactly what the old two steps did, for
// every kind of member, and never show a member a horse that isn't theirs to see.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_calls_together_1.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, member, world, join, rows, one, eq, ok } from "./harness/barn_care-helpers.mjs";

const CARDS = "select id from horsegpt.my_care_horse_cards($1::uuid[])";
const cards = async (who, ids = null) => { await as("authenticated", who.id); return (await rows(CARDS, [ids])).map((r) => r.id).sort(); };
// What the app did before: my_care_horses, then animals under row security.
const before = async (who) => {
  await as("authenticated", who.id);
  const ids = (await rows(`select animal_id from horsegpt.my_care_horses(null)`)).map((r) => r.animal_id);
  return (await rows(`select id from horsegpt.animals where id = any ($1) and hidden_at is null`, [ids])).map((r) => r.id).sort();
};
const same = async (people, asked, note) => {
  for (const [name, who] of Object.entries(people)) {
    const old = await before(who);
    eq(await cards(who), old, `${note}: ${name}, whole list`);
    eq(await cards(who, asked), old.filter((id) => asked.includes(id)), `${note}: ${name}, asked by id`);
    for (const id of asked) eq(await cards(who, [id]), old.includes(id) ? [id] : [], `${note}: ${name}, one horse`);
  }
};

await check("signed out: refused", async () => {
  await as("anon", null);
  await mustFail(CARDS, [null], /permission denied/);
  await mustFail(`select horsegpt._my_care_horse_ids(null)`, [], /permission denied/);
});

await check("a stranger sees no horse, by list or by id; owner, team, client and vet see what they saw before", async () => {
  const { O, M, S, N, C, V, X, AD, dash, rio } = await world();
  eq(await cards(X), [], "stranger's list");
  eq(await cards(X, [dash, rio]), [], "stranger asking by id");
  await as("authenticated", X.id);
  eq(await rows(`select x from horsegpt._my_care_horse_ids($1) x`, [[dash, rio]]), [], "stranger asking the inner lookup");
  eq(await cards(V), [dash], "the vet sees only the horse they were invited to");
  eq(await cards(V, [dash, rio]), [dash], "the vet asking for both");
  eq(await cards(C), [rio], "the client sees only their own horse");
  ok((await cards(M)).includes(dash), "the manager lost a horse");
  await same({ O, M, S, N, C, V, X, AD }, [dash, rio], "world");
});

await check("blocked, expired, taken back, left the barn, hidden: same answer as before, and gone when it should be", async () => {
  const { O, M, S, C, V, X, barn, dash, rio } = await world();
  const all = { O, M, S, C, V, X };
  await asOwner(); await db.query(`update horsegpt.horse_shares set expires_at = now() - interval '1 minute' where animal_id = $1 and user_id = $2`, [dash, V.id]);
  eq(await cards(V, [dash]), [], "an expired share still shows the horse"); await same(all, [dash, rio], "expired");
  await asOwner(); await db.query(`update horsegpt.horse_shares set expires_at = null, revoked_at = now() where animal_id = $1 and user_id = $2`, [dash, V.id]);
  eq(await cards(V, [dash]), [], "a share taken back still shows the horse"); await same(all, [dash, rio], "taken back");
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [O.id, S.id]);
  eq(await cards(S, [dash]), [], "a blocked member still sees the horse"); await same(all, [dash, rio], "blocked");
  await asOwner(); await db.query(`update horsegpt.barn_horses set ended_on = current_date where barn_id = $1 and animal_id = $2`, [barn, rio]);
  ok(!(await cards(M, [rio])).includes(rio), "the barn still sees a horse that left"); await same(all, [dash, rio], "left the barn");
  await asOwner(); await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`); eq((await db.query(`update horsegpt.animals set hidden_at = now() where id = $1`, [dash])).rowCount, 1, "admin hides a horse");
  eq(await cards(O, [dash]), [], "a hidden horse shows"); await same(all, [dash, rio], "hidden");
});

await check("a member with 260 horses gets all 260, one asked for comes alone, and unknown ids give nothing", async () => {
  await asOwner(); const me = await member(), other = await member();
  await db.query(`set local session_replication_role = replica`); // 50 a day is the limit; these came over many days
  await db.query(`insert into horsegpt.animals (owner_id, name, visibility) select $1, 'Sample ' || g, 'private' from generate_series(1, 260) g`, [me.id]);
  await db.query(`set local session_replication_role = origin`);
  const mine = await cards(me);
  eq(mine.length, 260, "how many"); eq(await cards(me, [mine[7]]), [mine[7]], "one horse");
  eq(await cards(me, [randomUUID()]), [], "unknown id"); eq(await cards(me, []), [], "nothing asked for");
  eq(await cards(other, mine), [], "another member asking for all 260 by id");
});

await check("details are the horse's own, and a vet invited later sees it at once", async () => {
  const { O, X, dash } = await world();
  await as("authenticated", O.id);
  const r = await one(`select * from horsegpt.my_care_horse_cards(array[$1::uuid])`, [dash]);
  eq([r.name, r.barn_name, r.sex], ["SAMPLE BRISK ARROW", "Dash", "gelding"], "details");
  await join(O, X, { role: "vet", animal: dash });
  eq(await cards(X), [dash], "the new vet");
});

await finish();
