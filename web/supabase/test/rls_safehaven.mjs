// SafeHaven: a rescue's horses, foster homes and notes stay with its team; an adopter sees only the agreement sent to them; a request for help is seen by nobody else.
import { finish } from "./harness/rls-harness.mjs";
import { birthDate } from "./harness/profiles_social-helpers.mjs";
import { add, as, asOwner, assert, check, db, farmPeople, member, one, ownRules, refused, rows, signedIn, tableRules } from "./harness/land-helpers.mjs";

const horse = (p, farm, more = {}) => add("safehaven_cases", { owner_id: p.owner, title: "Test Penny", horse_name: "Test Penny", farm_id: farm, ...more });
const retiree = (p, farm, more = {}) => add("safehaven_retirees", { horse_name: "Test Duke", farm_id: farm, ...more });
const TERMS = "The adopter gives this horse proper care and never sells it on.";
const SEND = "select horsegpt.safe_agreement_send($1, $2, $3, $4) as id", ANSWER = "select horsegpt.safe_agreement_answer($1, $2, $3)", BACK = "select horsegpt.safe_agreement_back($1)";
const handled = async (id) => { const h = `t${Math.random().toString(36).slice(2, 12)}`; await asOwner(); await db.query("delete from horsegpt.handles where target_id = $1", [id]);
  await db.query("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [h, id]); return h; };
const send = async (c, h) => (await one(SEND, [c.id, h, 50000, TERMS])).id;
const stage = async (c) => { await asOwner(); return one("select stage, status, adopted_on, next_check_on, fee_cents from horsegpt.safehaven_cases where id = $1", [c.id]); };
const due = async (id) => { await asOwner(); return one("select count(*)::int as n, max((starts_at at time zone tz)::date::text) as on from horsegpt.calendar_events where source_id = $1 and status = 'open'", [id]); };

await tableRules("safehaven_cases", { make: horse, change: ["condition", "Thin"], removes: ["owner"] });
await tableRules("safehaven_fosters", { make: (p, farm) => add("safehaven_fosters", { name: "Test foster", farm_id: farm }), change: ["notes", "x"], edits: ["owner", "money"] });
await tableRules("safehaven_notes", { make: async (p, farm) => add("safehaven_notes", { case_id: (await horse(p, farm)).id, body: "Test trim" }), change: ["body", "x"] });
await tableRules("safehaven_retirees", { make: retiree, change: ["notes", "x"] });
await ownRules("safehaven_cases", horse);
await ownRules("safehaven_retirees", retiree);
await ownRules("safehaven_fosters", (p, farm) => add("safehaven_fosters", { name: "Test foster", farm_id: farm }));

await check("an agreement goes to one adult, who alone can answer it; a yes places the horse and sets the first check-in", async () => {
  const p = await farmPeople(), h = await handled(p.stranger); await signedIn(p.owner); const c = await horse(p, p.farm);
  for (const who of ["editor", "viewer", "client", "stranger"]) { await signedIn(p[who]); await refused(SEND, [c.id, h, 0, TERMS], /HG_NOT_FOUND/); }
  await signedIn(p.owner); await refused(SEND, [c.id, "nobody-at-all", 0, TERMS], /HG_NO_MEMBER/); await refused(SEND, [c.id, h, 0, "short"], /HG_BAD_VALUE/);
  const a = await send(c, h); assert((await stage(c)).stage === "pending", "not pending");
  const sees = async (who) => { await signedIn(p[who]); return rows("select 1 from horsegpt.safehaven_agreements where id = $1", [a]); };
  for (const [who, n] of [["owner", 1], ["money", 1], ["stranger", 1], ["editor", 0], ["viewer", 0], ["client", 0]]) assert(await sees(who) === n, `${who} sees ${1 - n}`);
  await signedIn(p.stranger); assert(await rows("select 1 from horsegpt.safehaven_cases where id = $1", [c.id]) === 0, "the adopter reads the rescue's own file");
  await refused("update horsegpt.safehaven_agreements set terms = 'x' where id = $1", [a], /permission denied/);
  await signedIn(p.owner); await refused(ANSWER, [a, true, "Test Owner"], /HG_NOT_FOUND/);
  await signedIn(p.stranger); await refused(ANSWER, [a, true, " "], /HG_BAD_VALUE/); await db.query(ANSWER, [a, true, "Test Stranger"]); await refused(ANSWER, [a, false, null], /HG_NOT_FOUND/);
  const x = await stage(c); assert(x.stage === "adopted" && x.status === "placed" && Number(x.fee_cents) === 50000 && x.next_check_on !== null && (await due(c.id)).n === 1, JSON.stringify(x));
  await signedIn(p.owner); await refused(SEND, [c.id, h, 0, TERMS], /HG_PLACED/); await refused(BACK, [a], /HG_NOT_FOUND/);
  await db.query("delete from horsegpt.safehaven_cases where id = $1", [c.id]);
  assert(await sees("owner") === 1 && await sees("stranger") === 1 && await sees("money") === 0, "who keeps the signed agreement"); assert((await due(c.id)).n === 0, "the check-in stayed");
});

await check("a new agreement or taking it back closes the old one, a no frees the horse, and a child can't adopt", async () => {
  const p = await farmPeople(), h = await handled(p.stranger); const kid = await member({ is_18_plus: false, birth_date: birthDate(15) }), kh = await handled(kid);
  await signedIn(p.owner); const c = await horse(p, null); await refused(SEND, [c.id, kh, 0, TERMS], /HG_ADULT/);
  const first = await send(c, h), second = await send(c, h); await signedIn(p.stranger); await refused(ANSWER, [first, true, "Test Stranger"], /HG_NOT_FOUND/);
  await db.query(ANSWER, [second, false, null]); assert((await stage(c)).stage === "ready", "after a no");
  await signedIn(p.owner); const third = await send(c, h); await signedIn(p.stranger); await refused(BACK, [third], /HG_NOT_FOUND/);
  await signedIn(p.owner); await db.query(BACK, [third]); assert((await stage(c)).stage === "ready", "after taking it back"); await signedIn(p.stranger); await refused(ANSWER, [third, true, "Test Stranger"], /HG_NOT_FOUND/);
  await signedIn(p.owner); const fourth = await send(c, h); await db.query("delete from horsegpt.safehaven_cases where id = $1", [c.id]); await signedIn(p.stranger); await refused(ANSWER, [fourth, true, "Test Stranger"], /HG_NOT_FOUND/);
});

await check("a yes only marks the rescue's own public listing adopted", async () => {
  const p = await farmPeople(), h = await handled(p.stranger); await signedIn(p.editor);
  const theirs = await add("rehoming_listings", { owner_id: p.editor, kind: "rehoming", horse_name: "Test other", story: "Test story for a horse that needs a home." });
  await signedIn(p.owner); const c = await horse(p, null, { listing_id: theirs.id }), a = await send(c, h); await signedIn(p.stranger); await db.query(ANSWER, [a, true, "Test Stranger"]);
  await asOwner(); assert((await one("select status from horsegpt.rehoming_listings where id = $1", [theirs.id])).status === "available", "someone else's listing changed");
});

await check("board comes round each month on its own day, from the page or the calendar", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const r = await retiree(p, p.farm, { next_board_on: "2027-01-31", board_day: 31 });
  const pay = async () => (await one("select horsegpt.safe_board_paid($1)::text as on", [r.id])).on;
  await signedIn(p.viewer); await refused("select horsegpt.safe_board_paid($1)", [r.id], /HG_NOT_FOUND/);
  await signedIn(p.owner); assert(await pay() === "2027-02-28", "February"); assert(await pay() === "2027-03-31", "March"); const d = await due(r.id); assert(d.n === 1 && d.on === "2027-03-31", JSON.stringify(d));
  await signedIn(p.owner); await db.query("update horsegpt.calendar_events set status = 'done' where source_id = $1 and status = 'open'", [r.id]);
  const e = await due(r.id); assert(e.n === 1 && e.on === "2027-04-30", JSON.stringify(e));
  await signedIn(p.owner); await db.query("update horsegpt.safehaven_retirees set status = 'passed', closed_at = now() where id = $1", [r.id]); assert((await due(r.id)).n === 0, "still due");
});

await check("a request for help is only its writer's, and only an admin edits the programs", async () => {
  const p = await farmPeople(); await signedIn(p.owner); const x = await add("safehaven_help", { needs: ["hay"], state: "TX", story: "Test private" });
  for (const who of ["editor", "money", "stranger"]) { await signedIn(p[who]); assert(await rows("select 1 from horsegpt.safehaven_help where id = $1", [x.id]) === 0, `${who} reads it`); }
  const SAVE = "select horsegpt.safe_program_save(null, 'Test program', '{hay}', '{TX}', 'Test hay help', null, null, 'https://example.org/test', true, 'A test reason that is long enough') as id";
  assert(await rows("select 1 from horsegpt.safehaven_programs") > 0, "no programs"); await refused(SAVE, [], /Only an admin/); await refused("update horsegpt.safehaven_programs set active = false", [], /permission denied/);
  await as("anon", null); for (const t of ["safehaven_help", "safehaven_agreements", "safehaven_programs"]) await refused(`select 1 from horsegpt.${t}`, [], /permission denied/);
});

await check("moving the horse to another stage takes a waiting agreement back, so a late yes can't undo what happened since", async () => {
  const p = await farmPeople(), h = await handled(p.stranger);
  for (const to of ["passed", "ready"]) {
    await signedIn(p.owner); const c = await horse(p, null), a = await send(c, h); await db.query("update horsegpt.safehaven_cases set stage = $2 where id = $1", [c.id, to]);
    await signedIn(p.stranger); await refused(ANSWER, [a, true, "Test Stranger"], /HG_NOT_FOUND/); const x = await stage(c); assert(x.stage === to && x.adopted_on === null, JSON.stringify(x));
  }
  await signedIn(p.owner); const c = await horse(p, null), a = await send(c, h); await db.query("update horsegpt.safehaven_cases set condition = 'Thin' where id = $1", [c.id]);
  await signedIn(p.stranger); await db.query(ANSWER, [a, true, "Test Stranger"]); assert((await stage(c)).stage === "adopted", "another change took it back");
});
await finish();
