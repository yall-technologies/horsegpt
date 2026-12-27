// HorseGPT papers and DNA tests asked for in the app: who can make, stop, check and answer, and that a sale or a change ends them.
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, expect, horse, member, n, one, rows } from "./harness/screen_gaps-helpers.mjs";

const set = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]); };
const open = async (code) => { await as("service_role"); return (await one(`select horsegpt.horse_papers_open($1) v`, [code])).v; };
const make = async (who, h, breed = "none") => { await as("authenticated", who); return (await one(`select horsegpt.horse_papers_make($1, $2) c`, [h, breed])).c; };
/** Papers made in one test share one moment, so older ones are moved back. */
const older = async () => { await asOwner(); await db.query(`update horsegpt.horse_papers set created_at = created_at - interval '1 minute'`); };
async function ready(owner) {
  const h = await horse(owner);
  await db.query(`update horsegpt.animals set sex = 'mare', color = 'Bay', foal_year = 2019, sire = 'Sample Sire', dam = 'Sample Dam' where id = $1`, [h]);
  return h;
}
const ask = async (who, h, lab = "sample_lab") => { await as("authenticated", who); return (await one(`select horsegpt.horse_dna_ask($1, $2) id`, [h, lab])).id; };
const staff = async (who, id, step, result = null) => { await as("authenticated", who); await db.query(`select horsegpt.admin_dna_order($1, $2, 'LAB-1', 'Sample note', $3, 'Testing it')`, [id, step, result]); };
async function lab(boss) {
  await set("horse_dna_orders_on", true);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_dna_price('sample_lab', 'Sample Lab', 4500, true, 'Testing it')`);
}

await check("an owner makes papers, anyone with the code sees the facts and no person", async () => {
  const o = await member(); const h = await ready(o); const code = await make(o, h, "lost"); const v = await open(code);
  expect(/^[0-9A-F]{16}$/.test(code) && v.state === "current" && v.facts.sire === "Sample Sire" && v.breed_papers === "lost" && v.dna_checked === false, JSON.stringify(v));
  expect(Object.keys(v).sort().join() === "breed_papers,dna_checked,facts,made_on,state", "only these parts leave the database");
});
await check("facts that tell one horse from another come first, and the switch and daily limit hold", async () => {
  const o = await member(); const h = await horse(o);
  await as("authenticated", o); await mustFail(`select horsegpt.horse_papers_make($1, 'none')`, [h], /HG_NEED: sex,color,foaled/);
  await asOwner(); await db.query(`update horsegpt.animals set sex = 'mare', color = 'Bay', foal_year = 2019 where id = $1`, [h]);
  await set("horse_papers_per_day", 1); await make(o, h);
  await mustFail(`select horsegpt.horse_papers_make($1, 'none')`, [h], /HG_LIMIT: 1/);
  await set("horse_papers_on", false); await as("authenticated", o); await mustFail(`select horsegpt.horse_papers_make($1, 'none')`, [h], /HG_OFF/);
});
await check("only an owner makes, sees or stops papers", async () => {
  const o = await member(), x = await member(); const h = await ready(o); const code = await make(o, h);
  await as("authenticated", x);
  await mustFail(`select horsegpt.horse_papers_make($1, 'none')`, [h], /Only an owner/);
  expect(await n(`select count(*) n from horsegpt.horse_papers`) === 0, "someone else reads the papers");
  await asOwner(); const id = (await one(`select id from horsegpt.horse_papers where code = $1`, [code])).id;
  await as("authenticated", x); await mustFail(`select horsegpt.horse_papers_stop($1)`, [id], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.horse_papers_open($1)`, [code], /permission denied/);
  await as("authenticated", o); await mustFail(`insert into horsegpt.horse_papers (animal_id, facts) values ($1, '{}')`, [h], /permission denied/);
  await mustFail(`update horsegpt.horse_papers set dna_checked = true where id = $1`, [id], /permission denied/);
  await db.query(`select horsegpt.horse_papers_stop($1)`, [id]);
  expect((await open(code)).state === "stopped", "stopped");
});
await check("newer papers, a changed fact, a sale, a hidden horse and the switch each end what a code says", async () => {
  const o = await member(), b = await member(); const h = await ready(o);
  const first = await make(o, h); await older(); const second = await make(o, h);
  expect((await open(first)).state === "replaced" && (await open(second)).state === "current", "replaced");
  await asOwner(); await db.query(`update horsegpt.animals set color = 'Black' where id = $1`, [h]);
  expect((await open(second)).state === "changed", "changed");
  await asOwner(); await db.query(`select horsegpt._animal_do_transfer($1, $2, current_date, 'test')`, [h, b]);
  expect((await open(second)).state === "sold", "sold");
  await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.horse_papers`) === 0, "the buyer reads the seller's papers");
  await as("authenticated", o); expect(await n(`select count(*) n from horsegpt.horse_papers`) === 0, "the seller still reads them");
  await asOwner(); await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`); const hide = (on) => db.query(`update horsegpt.animals set hidden_at = case when $2 then now() end where id = $1`, [h, on]);
  await hide(true);
  expect(await open(second) === null, "a hidden horse opens");
  await asOwner(); await hide(false);
  await set("horse_papers_on", false); expect(await open(second) === null, "opens while switched off");
});
await check("a DNA test goes from asked to result, and only a match on the same parents marks the papers", async () => {
  const boss = await admin(), o = await member(); const h = await ready(o); await lab(boss);
  const id = await ask(o, h);
  await mustFail(`select horsegpt.horse_dna_ask($1, 'sample_lab')`, [h], /HG_ALREADY/);
  await mustFail(`select horsegpt.horse_dna_step($1, 'sent', current_date)`, [id], /HG_STEP/);
  await staff(boss, id, "arranged");
  await as("authenticated", o); await db.query(`select horsegpt.horse_dna_step($1, 'sent', current_date)`, [id]);
  await mustFail(`select horsegpt.horse_dna_step($1, 'stop')`, [id], /HG_STEP/);
  await staff(boss, id, "result", "sire_no"); expect((await open(await make(o, h))).dna_checked === false, "no match marks the papers");
  await staff(boss, id, "result", "match"); await older(); const code = await make(o, h);
  expect((await open(code)).dna_checked === true, "a match should mark new papers");
  await asOwner(); await db.query(`update horsegpt.animals set sire = 'Another Sample Sire' where id = $1`, [h]);
  const v = await open(code); expect(v.state === "changed", v.state);
  await older(); expect((await open(await make(o, h))).dna_checked === false, "a different sire keeps the old result");
  await asOwner(); expect((await rows(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'dna_order'`, [o])).length === 3, "each step tells the member");
});
await check("nobody but staff writes a result, and a test starts switched off and never charges", async () => {
  const boss = await admin(), o = await member(), x = await member(); const h = await ready(o);
  await as("authenticated", o); await mustFail(`select horsegpt.horse_dna_ask($1, 'sample_lab')`, [h], /HG_OFF/);
  await lab(boss); const id = await ask(o, h);
  await as("authenticated", o);
  await mustFail(`select horsegpt.admin_dna_order($1, 'result', null, null, 'match', 'Testing it')`, [id], /Only an admin/);
  await mustFail(`update horsegpt.stablebook_dna_orders set result = 'match' where id = $1`, [id], /permission denied/);
  await mustFail(`insert into horsegpt.stablebook_dna_orders (owner_id, animal_id, lab_key, price_cents, result) values ($1, $2, 'sample_lab', 0, 'match')`, [o, h], /permission denied/);
  await mustFail(`select horsegpt.admin_dna_price('sample_lab', 'Sample Lab', 1, true, 'Testing it')`, [], /Only an admin/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.stablebook_dna_orders`) === 0, "someone else reads the test");
  await mustFail(`select horsegpt.horse_dna_step($1, 'stop')`, [id], /HG_NOT_FOUND/); await mustFail(`select horsegpt.horse_dna_ask($1, 'sample_lab')`, [h], /Only an owner/);
  await as("authenticated", o); await db.query(`select horsegpt.horse_dna_step($1, 'stop')`, [id]);
  await as("authenticated", boss); await mustFail(`select horsegpt.admin_dna_order($1, 'arranged', null, null, null, 'Testing it')`, [id], /HG_STEP/);
});
await check("two copies put together keep the papers and the tests", async () => {
  const boss = await admin(), o = await member(); const kept = await ready(o), copy = await ready(o); await lab(boss);
  const code = await make(o, copy); await ask(o, copy);
  await as("authenticated", o); await db.query(`select horsegpt.horse_merge($1, $2)`, [kept, copy]);
  await asOwner();
  expect((await one(`select animal_id from horsegpt.horse_papers where code = $1`, [code])).animal_id === kept, "papers stayed on the copy");
  expect(await n(`select count(*) n from horsegpt.stablebook_dna_orders where animal_id = $1`, [kept]) === 1, "the test stayed on the copy");
});
await check("a newer test that says no beats an older match, and the papers stop saying checked", async () => {
  const boss = await admin(), o = await member(); const h = await ready(o); await lab(boss);
  const first = await ask(o, h); await staff(boss, first, "arranged"); await staff(boss, first, "result", "match"); const code = await make(o, h);
  expect((await open(code)).dna_checked, "a match should count");
  await asOwner(); await db.query(`update horsegpt.stablebook_dna_orders set created_at = created_at - interval '1 day'`);
  const next = await ask(o, h); await staff(boss, next, "arranged"); expect((await open(code)).state === "current", "an open test changes nothing yet");
  await staff(boss, next, "result", "both_no"); expect((await open(code)).state === "changed", "the old papers still say checked"); await older();
  expect((await open(await make(o, h))).dna_checked === false, "new papers still say checked");
});
await check("a sale stops an open test, the buyer can ask for their own, and nothing goes to the seller", async () => {
  const boss = await admin(), o = await member(), b = await member(); const h = await ready(o); await lab(boss); const id = await ask(o, h); await staff(boss, id, "arranged");
  await asOwner(); await db.query(`select horsegpt._animal_do_transfer($1, $2, current_date, 't')`, [h, b]);
  await as("authenticated", boss); await mustFail(`select horsegpt.admin_dna_order($1, 'result', null, null, 'both_no', 'Testing it')`, [id], /HG_STEP/);
  await asOwner(); expect(await n(`select count(*) n from horsegpt.notifications where user_id = $1 and title like '%new owner'`, [o]) === 1, "the seller is told it stopped");
  const mine = await ask(b, h); await staff(boss, mine, "arranged"); await staff(boss, mine, "result", "match");
  await asOwner(); expect(await n(`select count(*) n from horsegpt.notifications where user_id = $1 and title like 'The DNA result%'`, [o]) === 0, "the seller got the buyer's result");
  await as("authenticated", b); expect(await n(`select count(*) n from horsegpt.stablebook_dna_orders`) === 1, "the buyer sees their own test only");
  await as("authenticated", o); expect(await n(`select count(*) n from horsegpt.stablebook_dna_orders`) === 1, "the seller sees their own test only");
});
await check("everyone who manages the horse sees its open test, and the owner gets it when whoever asked has left", async () => {
  const boss = await admin(), o = await member(), t = await member(), x = await member(); const h = await ready(o); await lab(boss); await asOwner();
  const line = (await one(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, source) values ($1, $2, 'trainer', 'manage', 'active', 'admin') returning id`, [h, t])).id;
  const id = await ask(t, h); const sees = async (who) => { await as("authenticated", who); return n(`select count(*) n from horsegpt.stablebook_dna_orders where id = $1`, [id]); };
  expect(await sees(o) === 1 && await sees(x) === 0, "the owner sees it and a stranger doesn't");
  await staff(boss, id, "arranged"); await asOwner(); await db.query(`update horsegpt.animal_ties set status = 'ended', end_date = current_date where id = $1`, [line]);
  await staff(boss, id, "result", "match"); await asOwner();
  expect(await n(`select count(*) n from horsegpt.notifications where user_id = $1 and title like 'The DNA result%'`, [o]) === 1 && await n(`select count(*) n from horsegpt.notifications where user_id = $1 and title like 'The DNA result%'`, [t]) === 0, "the result went to the wrong person");
  expect(await sees(o) === 1 && await sees(t) === 0, "who sees it now is wrong");
});
await check("an account with papers and a test can be deleted, and both go with its horse", async () => {
  const boss = await admin(), o = await member(); const h = await ready(o); await lab(boss); const code = await make(o, h); await ask(o, h);
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [o]); await db.query("set constraints all immediate");
  expect(await open(code) === null, "the code still opens"); await asOwner();
  expect(await n(`select count(*) n from horsegpt.stablebook_dna_orders where animal_id = $1`, [h]) === 0, "the test is left behind");
});
await check("an account can be deleted after its horse was offered, taken back or claimed, and other horses keep their hand-overs", async () => {
  const o = await member(), b = await member(); await asOwner();
  const put = (h, kind, from, to, by, status, decided) => db.query(`insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, created_by, status, decided_by) values ($1, $2, $3, $4, $5, $6, $7)`, [h, kind, from, to, by, status, decided]);
  const mine = [await horse(o), await horse(o), await horse(o)], other = await horse(b);
  await put(mine[0], "offer", o, b, o, "pending", null); await put(mine[1], "offer", o, b, o, "cancelled", o); await put(mine[2], "claim", o, null, b, "declined", o);
  await put(other, "claim", b, null, o, "declined", b);
  await db.query(`delete from auth.users where id = $1`, [o]); await db.query("set constraints all immediate");
  expect(await n(`select count(*) n from horsegpt.animal_transfers where animal_id = any($1::uuid[])`, [mine]) === 0, "a hand-over is left without its horse");
  expect(await n(`select count(*) n from horsegpt.animal_transfers where animal_id = $1`, [other]) === 1, "another member's horse lost its hand-over");
});
await check("my data download holds the papers I made and the tests I asked for, and nobody else's", async () => {
  const boss = await admin(), o = await member(), x = await member(); const h = await ready(o); await lab(boss); const code = await make(o, h); await ask(o, h);
  const mine = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() v`)).v; };
  const v = await mine(o); expect(v.horse_papers[0]?.code === code && v.dna_requests.length === 1, "missing from the owner's download");
  const w = await mine(x); expect(w.horse_papers.length === 0 && w.dna_requests.length === 0, "in a stranger's download");
});
await finish();
