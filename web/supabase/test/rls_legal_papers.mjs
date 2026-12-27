// DealPapers: who can make, read, send, change and sign a paper; the library and the state signs. Care plans: rls_legal_care_plans.mjs.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { BOARD, SALE, force, handle, save, seen, send, set, sign, teenOf, words } from "./harness/legal-papers-helpers.mjs";

await check("a paper is filled from its form, and a draft is its maker's alone, staff included", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await save("bill_of_sale", w.dash, SALE);
  const d = await one(`select title, body, kind, status, made_here, draft_wording from horsegpt.dealpapers where id = $1`, [p]);
  eq([d.title, d.kind, d.status, d.made_here, d.draft_wording], ["Bill of sale: SAMPLE BRISK ARROW", "bill_of_sale", "draft", true, true], "saved");
  ok(d.body.includes("for $4,500.00 on December 20, 2026") && d.body.includes("a claim on it except: none.") && d.body.includes("Cribs (state)"), "blanks filled, braces from a member are only words");
  ok(!/[{}]/.test(d.body), "no blank left open");
  for (const who of [w.X, w.M, w.AD]) { await as("authenticated", who.id); eq(await seen(p), 0, "nobody else reads a draft"); }
  await as("authenticated", w.O.id);
  const half = await save("bill_of_sale", null, { maker_name: "Olive Owner" });
  const h = (await one(`select body from horsegpt.dealpapers where id = $1`, [half])).body;
  ok(h.includes("has told the buyer about: __________.") && h.includes("a claim on it except: none."), "a blank that must be filled prints as a line, never as none");
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.paper_save($1, 'bill_of_sale', null, '{}')`, [p], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.paper_off($1)`, [p], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.dealpapers (owner_id, kind) values ($1, 'contract')`, [w.X.id], /permission denied/);
  eq((await one(`select horsegpt.papers_missing($1) m`, [p])).m, [], "says nothing about another member's paper");
  await as("anon");
  await mustFail(`select horsegpt.paper_save(null, 'bill_of_sale', null, '{}')`, [], /permission denied/);
});

await check("only an owner puts a horse on a paper: not its barn, manager, helper, client or a stranger", async () => {
  const w = await world();
  for (const who of [w.O, w.M, w.S, w.V, w.X]) { await as("authenticated", who.id); await mustFail(`select horsegpt.paper_save(null, 'boarding', $1, '{}')`, [w.rio], /HG_NOT_YOURS/); }
  await as("authenticated", w.O.id);
  const p = await save("bill_of_sale", w.dash, SALE);
  const h = await handle(w.X.id);
  await force(`update horsegpt.animals set owner_id = $2 where id = $1`, [w.dash, w.C.id]);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, h, await words(p)], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.paper_save($1, null, $2, $3)`, [p, w.dash, JSON.stringify(SALE)], /HG_NOT_YOURS/);
});

await check("bad blanks are refused and required ones are asked for before sending", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.paper_save(null, 'boarding', null, '{"starts":"2026-02-31"}')`, [], /HG_BAD_DATE/);
  await mustFail(`select horsegpt.paper_save(null, 'boarding', null, '{"price":"12.50"}')`, [], /HG_BAD_NUMBER/);
  await mustFail(`select horsegpt.paper_save(null, 'boarding', null, '{"starts":"2027-02-01","ends":"2027-01-01"}')`, [], /HG_BAD_ENDS/);
  await mustFail(`select horsegpt.paper_save(null, 'boarding', null, $1)`, [JSON.stringify({ due: "x".repeat(201) })], /HG_TOO_LONG/);
  await mustFail(`select horsegpt.paper_save(null, 'spaceship', null, '{}')`, [], /HG_NOT_FOUND/);
  const p = await save("boarding", null, { price: "100" });
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, h, await words(p)], /HG_MISSING: Barn: full legal name/);
  await mustFail(`select horsegpt.paper_hand_signed($1, current_date)`, [p], /HG_MISSING/);
});

await check("sent, signed by both, and each side gets the end and notice days on a private calendar", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const p = await save("boarding", w.dash, BOARD);
  await mustFail(`select horsegpt.deal_paper_sign($1, 'Olive Owner', null)`, [p], /HG_NOT_SENT/);
  await mustFail(`select horsegpt.paper_send($1, $2, 'old words')`, [p, h], /HG_CHANGED/);
  await send(p, h);
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, h, await words(p)], /HG_SENT/);
  await mustFail(`select horsegpt.paper_hand_signed($1, current_date)`, [p], /HG_SENT/);
  eq(await sign(p, "Olive Owner"), "waiting", "one side");
  await as("authenticated", w.X.id);
  eq(await seen(p), 1, "the other side reads it once sent");
  await mustFail(`select horsegpt.deal_paper_terms($1, null, null)`, [p], /HG_MAKER_ONLY/);
  await mustFail(`select horsegpt.deal_paper_terms($1, 'Free board', null)`, [p], /HG_MAKER_ONLY/);
  eq(await sign(p, "Xavier Buyer"), "signed", "both sides");
  await mustFail(`select horsegpt.paper_off($1)`, [p], /HG_SIGNED/);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.paper_save($1, null, $2, '{}')`, [p, w.dash], /HG_SIGNED/);
  for (const who of [w.O, w.X]) {
    await as("authenticated", who.id);
    eq((await rows(`select kind, (starts_at at time zone 'UTC')::date::text d from horsegpt.calendar_events where source_id = $1 and created_by = $2 order by starts_at`, [p, who.id])).map((r) => r.kind + " " + r.d), ["paper_notice 2090-12-01", "paper_ends 2090-12-31"], "their own dates");
    eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_id = $1`, [p]), 2, "and nobody else's");
  }
  await as("authenticated", w.M.id);
  eq(await seen(p), 0, "the barn's manager doesn't read it");
});

await check("a change to a sent paper takes both names off, tells the other side, and counts toward the daily limit", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await set("papers_sends_per_day", 3);
  await as("authenticated", w.O.id);
  const p = await save("boarding", w.dash, BOARD);
  await send(p, h); await sign(p, "Olive Owner");
  await save(null, w.dash, BOARD, p);
  ok((await one(`select owner_signed from horsegpt.dealpapers where id = $1`, [p])).owner_signed, "saving the same words changes nothing");
  await save(null, w.dash, { ...BOARD, price: "70000" }, p);
  eq((await one(`select owner_signed from horsegpt.dealpapers where id = $1`, [p])).owner_signed, null, "name off");
  await save(null, w.dash, { ...BOARD, price: "80000" }, p);
  await mustFail(`select horsegpt.paper_save($1, null, $2, $3)`, [p, w.dash, JSON.stringify({ ...BOARD, price: "90000" })], /HG_DAY_LIMIT/);
  const p2 = await save("boarding", w.dash, BOARD);
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p2, h, await words(p2)], /HG_DAY_LIMIT/);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and ref_id = $2`, [w.X.id, p]), 4, "sent, signed, two changes");
  await set("papers_new_per_day", 2);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.paper_save(null, 'boarding', null, '{}')`, [], /HG_DAY_LIMIT/);
});

await check("called off by either side; a called-off paper can't be signed", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const draft = await save("boarding", null, {});
  eq((await one(`select horsegpt.paper_off($1) r`, [draft])).r, "deleted", "a draft goes");
  const p = await save("boarding", w.dash, BOARD);
  await send(p, h);
  await as("authenticated", w.X.id);
  eq((await one(`select horsegpt.paper_off($1) r`, [p])).r, "off", "the other side says no");
  await mustFail(`select horsegpt.deal_paper_sign($1, 'Xavier Buyer', null)`, [p], /HG_NOT_SENT/);
});

await check("under 18: never the maker, never the other side; no paper crosses between an adult and a teen", async () => {
  const w = await world();
  await asOwner();
  const teen = await teenOf(await member());
  const h = await handle(teen.id);
  await as("authenticated", w.O.id);
  const p = await save("release", null, { maker_name: "Olive Owner", other_name: "Teen Rider", activity: "A lesson", place: "Cedar Draw", starts: "2026-12-28", state: "Texas" });
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, h, await words(p)], /HG_ADULTS|HG_NO_MEMBER/);
  const plan = (await one(`select horsegpt.care_plan_save($1, '{"guardian_name":"Teen Rider"}') id`, [w.dash])).id;
  await mustFail(`select horsegpt.care_plan_share($1, $2)`, [plan, h], /HG_ADULTS|HG_NO_MEMBER/);
  const o = await handle(w.O.id);
  await as("authenticated", teen.id);
  await mustFail(`select horsegpt.paper_save(null, 'release', null, '{}')`, [], /HG_ADULTS/);
  await mustFail(`select horsegpt.care_plan_save($1, '{"guardian_name":"A"}')`, [w.dash], /HG_ADULTS/);
  ok(o, "handle");
});

await check("a block stops a paper and a plan, and a member can't send one to themselves", async () => {
  const w = await world();
  const h = await handle(w.X.id), own = await handle(w.O.id);
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [w.X.id, w.O.id]);
  await as("authenticated", w.O.id);
  const p = await save("boarding", w.dash, BOARD);
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, h, await words(p)], /HG_NO_MEMBER/);
  await mustFail(`select horsegpt.paper_send($1, $2, $3)`, [p, own, await words(p)], /HG_SELF/);
  await asOwner(); await db.query(`delete from horsegpt.blocks where blocker = $1`, [w.X.id]);
  await as("authenticated", w.O.id);
  await send(p, h);
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [w.X.id, w.O.id]);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.paper_save($1, null, $2, $3)`, [p, w.dash, JSON.stringify({ ...BOARD, price: "1" })], /HG_NO_MEMBER/);
});

await check("when a side deletes their account a signed paper stays for the other, and an open one goes", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const done = await save("boarding", w.dash, BOARD), open = await save("boarding", w.dash, BOARD), hand = await save("boarding", w.dash, BOARD);
  await send(done, h); await sign(done, "Olive Owner"); await send(open, h);
  await db.query(`select horsegpt.paper_hand_signed($1, current_date)`, [hand]);
  await as("authenticated", w.X.id); await sign(done, "Xavier Buyer");
  await asOwner(); await db.query(`delete from horsegpt.accounts where user_id = $1`, [w.X.id]);
  await as("authenticated", w.O.id);
  eq([await seen(done), await seen(open), await seen(hand)], [1, 0, 1], "the owner keeps what was signed");
});

await check("a horse sold to somebody else after the paper was sent: neither side can sign; sold to the other side, they can", async () => {
  const w = await world();
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  const p = await save("bill_of_sale", w.dash, SALE);
  await send(p, h);
  await force(`update horsegpt.animals set owner_id = $2 where id = $1`, [w.dash, w.C.id]);
  for (const [who, name] of [[w.O, "Olive Owner"], [w.X, "Xavier Buyer"]]) { await as("authenticated", who.id); await mustFail(`select horsegpt.deal_paper_sign($1, $2, $3)`, [p, name, await words(p)], /HG_HORSE_MOVED/); }
  await force(`update horsegpt.animals set owner_id = $2 where id = $1`, [w.dash, w.X.id]);
  await as("authenticated", w.O.id);
  eq(await sign(p, "Olive Owner"), "waiting", "the buyer already has the horse");
  await as("authenticated", w.X.id);
  eq(await sign(p, "Xavier Buyer"), "signed", "both");
});

await check("a co-owner starts a paper or a plan only with the right to edit the horse's record", async () => {
  const w = await world();
  await force(`insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps, permission) values ($1, $2, 100, 'view')`, [w.dash, w.X.id]);
  for (const may of ["view", "add_records"]) {
    await force(`update horsegpt.horse_ownership_shares set permission = $3 where animal_id = $1 and user_id = $2`, [w.dash, w.X.id, may]);
    await as("authenticated", w.X.id);
    await mustFail(`select horsegpt.paper_save(null, 'bill_of_sale', $1, '{}')`, [w.dash], /HG_NOT_YOURS/);
    await mustFail(`select horsegpt.care_plan_save($1, '{"guardian_name":"A"}')`, [w.dash], /HG_NOT_YOURS/);
  }
  await force(`update horsegpt.horse_ownership_shares set permission = 'edit' where animal_id = $1 and user_id = $2`, [w.dash, w.X.id]);
  await as("authenticated", w.X.id);
  ok(await save("bill_of_sale", w.dash, SALE), "with it, yes");
});

await check("only an admin changes the library; new wording is a draft again; a sign needs its source", async () => {
  const w = await world();
  const t = { name: "Bill of sale", summary: "Selling a horse", enabled: true, body: "{maker_name} sells {horse} to {other_name} for {price}. That is all.", attorney_ok_on: "2026-12-27" };
  const edit = (p) => [`select horsegpt.admin_legal_template('bill_of_sale', $1, 'test')`, [JSON.stringify(p)]];
  await as("authenticated", w.O.id);
  await mustFail(...edit(t), /Only an admin/);
  await mustFail(`select horsegpt.admin_legal_notice('TX', '{}', 'test')`, [], /Only an admin/);
  await mustFail(`update horsegpt.legal_templates set name = 'x'`, [], /permission denied/);
  await as("authenticated", w.AD.id);
  await mustFail(...edit({ ...t, body: "{nobody} sells {horse} to {other_name} for {price}, as agreed." }), /HG_BAD_BLANK: nobody/);
  await db.query(...edit(t));
  const day = async () => (await one(`select attorney_ok_on::text d from horsegpt.legal_templates where key = 'bill_of_sale'`)).d;
  eq(await day(), "2026-12-27", "read by an attorney");
  await db.query(...edit({ ...t, body: t.body + " Changed." }));
  eq(await day(), null, "a draft again");
  await mustFail(`select horsegpt.admin_legal_notice('TX', '{"sign_text":"WARNING some words"}', 'test')`, [], /HG_NEEDS_SOURCE/);
  await db.query(`select horsegpt.admin_legal_notice('TX', '{"sign_text":"WARNING some words","source_url":"https://example.test/law","checked_on":"2026-12-27"}', 'test')`);
  await mustFail(...edit({ ...t, attorney_ok_on: "2999-01-01" }), /HG_BAD_DATE/);
  await mustFail(`select horsegpt.admin_legal_notice('TX', '{"sign_text":"WARNING some words","source_url":"https://example.test/law","checked_on":"2999-01-01"}', 'test')`, [], /HG_BAD_DATE/);
  await as("anon");
  await mustFail(`select count(*) from horsegpt.legal_notices`, [], /permission denied/);
});

await check("two copies of a horse put together: its care plan and papers go along, the signed words stay, and it all comes back", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const horse = async () => (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'SAMPLE BRISK ARROW') returning id`, [w.O.id])).id;
  const kept = await horse(); const copy = await horse();
  const plan = async (a) => (await one(`select horsegpt.care_plan_save($1, '{"guardian_name":"Xavier"}') id`, [a])).id;
  const c = await plan(copy); const draft = await save("bill_of_sale", copy, SALE); const signed = await save("bill_of_sale", copy, SALE);
  const h = await handle(w.X.id);
  await as("authenticated", w.O.id);
  await send(signed, h); await sign(signed, "Olive Owner");
  await as("authenticated", w.X.id);
  eq(await sign(signed, "Xavier Buyer"), "signed", "both signed");
  const before = await words(signed);
  const at = async () => { await asOwner(); return [(await one(`select animal_id a from horsegpt.legal_care_plans where id = $1`, [c])).a, ...(await rows(`select horse_uuid a from horsegpt.dealpapers where id = any($1) order by id = $2`, [[draft, signed], signed])).map((r) => r.a)]; };
  await as("authenticated", w.O.id);
  const merge = async () => { await as("authenticated", w.O.id); return (await one(`select horsegpt.horse_merge($1, $2) r`, [kept, copy])).r; };
  const r = await merge();
  eq(await at(), [kept, kept, kept], "all three name the horse that was kept");
  eq(await words(signed), before, "the signed words didn't change");
  await as("authenticated", w.O.id);
  await send(draft, h);
  await db.query(`select horsegpt.horse_unmerge($1)`, [r.id]);
  eq(await at(), [copy, copy, copy], "back on the copy");
  await as("authenticated", w.O.id);
  await plan(kept);
  eq([(await merge()).left, (await at())[0]], [1, copy], "a second plan for the same horse stays where it was");
});

await finish();
