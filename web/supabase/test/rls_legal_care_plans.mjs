// DealPapers: care plans. Who reads one, what a yes covers, and what ends the sharing.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { force, handle, set, words } from "./harness/legal-papers-helpers.mjs";

// Yes to the words as they stand now.
const yes = (c) => db.query(`select horsegpt.care_plan_answer(id, true, updated_at) from horsegpt.care_plans_mine($1)`, [c]);

await check("a care plan is its writer's, then the guardian's while shared and while the writer owns the horse", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.care_plan_save($1, '{"guardian_name":"A"}')`, [w.rio], /HG_NOT_YOURS/);
  const c = (await one(`select horsegpt.care_plan_save($1, $2) id`, [w.dash, JSON.stringify({ guardian_name: "Xavier", money_cents: "500000", care: "Two flakes" })])).id;
  const list = () => rows(`select id, mine, horse, animal_id, answer from horsegpt.care_plans_mine()`);
  for (const who of [w.X, w.M, w.AD]) { await as("authenticated", who.id); eq((await list()).length, 0, "private"); eq(await cnt(`select count(*) n from horsegpt.legal_care_plans`), 0, "table too"); }
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.care_plan_share($1, $2)`, [c, h]);
  await as("authenticated", w.X.id);
  eq(await list(), [{ id: c, mine: false, horse: "SAMPLE BRISK ARROW", animal_id: null, answer: null }], "the guardian reads it");
  await mustFail(`select horsegpt.care_plan_drop($1)`, [c], /HG_NOT_FOUND/);
  await yes(c);
  await force(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [w.O.id]);
  await as("authenticated", w.X.id);
  eq((await list()).length, 1, "still there when the writer's account closes");
  await force(`update horsegpt.animals set owner_id = $2 where id = $1`, [w.dash, w.C.id]);
  await as("authenticated", w.X.id);
  eq((await list()).length, 0, "gone after the horse is sold");
  await mustFail(`select horsegpt.care_plan_answer($1, false)`, [c], /HG_NOT_FOUND/);
});

await check("a guardian who says no loses the plan, and sharing counts toward the daily limit", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await set("papers_sends_per_day", 2);
  await as("authenticated", w.O.id);
  const c = (await one(`select horsegpt.care_plan_save($1, '{"guardian_name":"Xavier"}') id`, [w.dash])).id;
  await db.query(`select horsegpt.care_plan_share($1, $2)`, [c, h]);
  await as("authenticated", w.X.id);
  await db.query(`select horsegpt.care_plan_answer($1, false)`, [c]);
  eq(await cnt(`select count(*) n from horsegpt.care_plans_mine()`), 0, "gone");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.care_plan_unshare($1)`, [c]);
  await db.query(`select horsegpt.care_plan_share($1, $2)`, [c, h]);
  await db.query(`select horsegpt.care_plan_unshare($1)`, [c]);
  await mustFail(`select horsegpt.care_plan_share($1, $2)`, [c, h], /HG_DAY_LIMIT/);
});

const PLAN = { guardian_name: "Xavier", money_cents: "1000000", care: "Two flakes" };
const planSave = async (w, p) => (await one(`select horsegpt.care_plan_save($1, $2) id`, [w.dash, JSON.stringify(p)])).id;
const planRow = async (c) => { await asOwner(); return one(`select guardian_id, shared_at is not null shared, answer, updated_at::text at from horsegpt.legal_care_plans where id = $1`, [c]); };
const told = async (who, c) => { await asOwner(); return (await rows(`select title from horsegpt.notifications where user_id = $1 and ref_id = $2 order by created_at, id`, [who.id, c])).map((r) => r.title); };
const sharedYes = async (w) => {
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const c = await planSave(w, PLAN);
  await db.query(`select horsegpt.care_plan_share($1, $2)`, [c, h]);
  await as("authenticated", w.X.id);
  await yes(c);
  return c;
};

await check("a yes is to the words that were read: a changed plan asks again, tells the guardian and counts; a new name ends the sharing", async () => {
  const w = await world();
  await set("papers_sends_per_day", 2);
  const c = await sharedYes(w);
  const before = await planRow(c), said = (await told(w.X, c)).length;
  await as("authenticated", w.O.id);
  eq(await planSave(w, { ...PLAN, guardian_name: " Xavier " }), c, "the same words again");
  eq([await planRow(c), (await told(w.X, c)).length], [before, said], "change nothing and tell nobody");
  await as("authenticated", w.O.id);
  await planSave(w, { ...PLAN, money_cents: "0" });
  const r = await planRow(c), list = await told(w.X, c);
  eq([r.guardian_id, r.shared, r.answer, list.length], [w.X.id, true, null, said + 1], "still shared, asked again, told once");
  ok(list.some((t) => t.includes("Read it and answer again")), "in words that say so");
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.care_plan_save($1, $2)`, [w.dash, JSON.stringify({ ...PLAN, money_cents: "5" })], /HG_DAY_LIMIT/);
  await as("authenticated", w.X.id);
  await yes(c);
  await as("authenticated", w.O.id);
  await planSave(w, { ...PLAN, guardian_name: "Vera", guardian_contact: "555-0100", money_cents: "0" });
  const v = await planRow(c);
  eq([v.guardian_id, v.shared, v.answer], [null, false, null], "somebody else is named: not shared, no answer");
  ok((await told(w.X, c)).some((t) => t.includes("names somebody else")), "the person who said yes hears it");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_plans_mine()`), 0, "and can't read the new person's phone");
  await mustFail(`select horsegpt.care_plan_answer($1, true)`, [c], /HG_NOT_FOUND/);
});

await check("a yes from a page opened before the plan changed is refused; a no from it still counts", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const c = await planSave(w, PLAN);
  await db.query(`select horsegpt.care_plan_share($1, $2)`, [c, h]);
  // The whole test is one transaction with one clock, so the page's day is set back by hand.
  await force(`update horsegpt.legal_care_plans set updated_at = now() - interval '1 hour' where id = $1`, [c]);
  await as("authenticated", w.X.id);
  const seen = (await one(`select updated_at::text at from horsegpt.care_plans_mine($1)`, [c])).at;
  await as("authenticated", w.O.id);
  await planSave(w, { ...PLAN, money_cents: "0" });
  const said = (await told(w.O, c)).length;
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.care_plan_answer($1, true, $2)`, [c, seen], /HG_PLAN_CHANGED/);
  await mustFail(`select horsegpt.care_plan_answer($1, true)`, [c], /HG_PLAN_CHANGED/);
  eq([(await planRow(c)).answer, (await told(w.O, c)).length], [null, said], "no answer, and the writer isn't told");
  await as("authenticated", w.X.id);
  await yes(c);
  eq((await planRow(c)).answer, "yes", "the new words, read, can be agreed to");
  await as("authenticated", w.X.id);
  await db.query(`select horsegpt.care_plan_answer($1, false, $2)`, [c, seen]);
  eq((await planRow(c)).answer, "no", "a no is always taken");
});

await check("a no stays a no when the plan changes, and nobody is told", async () => {
  const w = await world();
  const c = await sharedYes(w);
  await as("authenticated", w.X.id);
  await db.query(`select horsegpt.care_plan_answer($1, false)`, [c]);
  const said = (await told(w.X, c)).length;
  await as("authenticated", w.O.id);
  await planSave(w, { ...PLAN, care: "Three flakes" });
  eq([(await planRow(c)).answer, (await told(w.X, c)).length], ["no", said], "left in peace");
});

await check("a block by either side ends what the guardian reads and answers, and the next change ends the sharing without a word", async () => {
  for (const by of ["owner", "guardian"]) {
    const w = await world();
    const c = await sharedYes(w);
    const pair = by === "owner" ? [w.O.id, w.X.id] : [w.X.id, w.O.id];
    await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, pair);
    await as("authenticated", w.X.id);
    eq([await cnt(`select count(*) n from horsegpt.care_plans_mine()`), await cnt(`select count(*) n from horsegpt.care_plans_mine($1)`, [c])], [0, 0], `blocked by the ${by}: not on the list, not by its address`);
    await mustFail(`select horsegpt.care_plan_answer($1, false)`, [c], /HG_NOT_FOUND/);
    const said = (await told(w.X, c)).length;
    await as("authenticated", w.O.id);
    eq(await cnt(`select count(*) n from horsegpt.care_plans_mine()`), 1, "its writer still has it");
    await planSave(w, { ...PLAN, care: "Three flakes" });
    eq([(await planRow(c)).shared, (await told(w.X, c)).length], [false, said], "sharing over, nobody told");
  }
});

await finish();
