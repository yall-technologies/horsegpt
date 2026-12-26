// Quote requests, quotes, jobs, clients and visit workbooks (20261225190300). Made-up people and prices; no money moves.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_directory_work.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate } from "./harness/profiles_social-helpers.mjs";
import { business, counts, enter, once, person, run, same, val } from "./harness/biz-helpers.mjs";

const HIDDEN = ["biz_asks", "biz_ask_pros", "biz_quotes", "biz_jobs", "biz_clients", "biz_workbooks"];
const send = (uid, pages, more = {}) => once(uid, "biz_ask_send", { what: "Reset two horses", city: "Sampleton", state: "UT", pages, ...more });
const quote = (b, ask, cents = 12000) => once(b.owner, "biz_quote_send", b.id, ask, { lines: [{ what: "Reset", qty: 2, cents }], when_text: "Friday" });
async function horse(owner) {
  await enter(owner);
  return val("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Horse') returning id", [owner]);
}
async function hired() {
  const [b, me] = [await business(), await person()];
  const h = await horse(me);
  const ask = await send(me, [b.id], { horses: [h] });
  const job = await once(me, "biz_ask_answer", ask, "accept", await quote(b, ask));
  return { b, me, h, ask, job };
}

await check("a request reaches the business, a quote comes back, and a yes turns the others down and starts one job", async () => {
  const [a, b, me, other] = [await business(), await business(), await person(), await person()];
  const ask = await send(me, [a.id, b.id]);
  same((await run(a.owner, "biz_asks_for", a.id, null)).map((x) => [x.id, x.who, x.quote]), [[ask, "Test R.", null]], "inbox");
  const [qa, qb] = [await quote(a, ask), await quote(b, ask, 9000)];
  const mine = (await run(me, "my_asks", ask))[0];
  same(mine.sent_to.map((s) => s.quote.total_cents).sort(), [18000, 24000], "both quotes, added up by the database");
  same((await run(a.owner, "biz_asks_for", a.id, ask))[0].quote.total_cents, 24000, "a business sees only its own quote");
  await enter(other); await mustFail("select horsegpt.biz_ask_answer($1, 'accept', $2)", [ask, qa], /HG_NOT_FOUND/);
  const job = await once(me, "biz_ask_answer", ask, "accept", qb);
  await mustFail("select horsegpt.biz_ask_answer($1, 'accept', $2)", [ask, qa], /HG_CLOSED/);
  await asOwner(); same((await db.query("select state from horsegpt.biz_quotes where ask_id = $1 order by total_cents", [ask])).rows.map((r) => r.state), ["accepted", "declined"], "states");
  same((await run(b.owner, "biz_jobs_of", b.id, null)).map((j) => [j.id, j.stage, j.total_cents]), [[job, "yes", 18000]], "job");
  same((await run(b.owner, "biz_clients_of", b.id, null)).map((c) => [c.name, c.member, c.user_id]), [["Test R.", true, undefined]], "a client without the member's private id");
  same(await counts(other, HIDDEN), Object.fromEntries(HIDDEN.map((t) => [t, 0])), "nobody else reads any of it");
});

await check("under 18 can't ask for quotes, and nobody can ask with another member's horse or photo", async () => {
  const [b, kid, me, other] = [await business(), await person({ is_18_plus: false, birth_date: birthDate(16) }), await person(), await person()];
  await enter(kid); await mustFail("select horsegpt.biz_ask_send($1)", [JSON.stringify({ what: "Trim please", pages: [b.id] })], /HG_ADULTS/);
  const h = await horse(other);
  const ask = await send(me, [b.id], { horses: [h] });
  same((await run(me, "my_asks", ask))[0].horses, 0, "not my horse");
  await mustFail("select horsegpt.biz_ask_send($1)", [JSON.stringify({ what: "Trim please", pages: [b.id], photos: [`${other}/a.jpg`] })], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.biz_ask_send($1)", [JSON.stringify({ what: "Trim please" })], /HG_PICK_ONE/);
});

await check("an open request reaches the right kind of pro in the same state, and never past a block", async () => {
  const [near, vet, away, me] = [await business(), await business("vet"), await business("farrier", { state: "TX" }), await person()];
  await asOwner(); await db.query("update horsegpt.profiles set lat = 31, lng = -97 where id = $1", [away.id]);
  const ask = await send(me, [], { open_to_all: true, fits: "farrier" });
  const sees = async (b) => (await run(b.owner, "biz_asks_for", b.id, null)).some((x) => x.id === ask);
  same([await sees(near), await sees(vet), await sees(away)], [true, false, false], "who gets it");
  await enter(vet.owner); await mustFail("select horsegpt.biz_quote_send($1, $2, '{\"lines\":[{\"what\":\"x\",\"cents\":1}]}')", [vet.id, ask], /HG_NOT_FOUND/);
  await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [me, near.owner]);
  same(await sees(near), false, "blocked");
});

await check("a job moves in order, only the business marks it done or paid, and either side can call it off", async () => {
  const { b, me, job } = await hired();
  await enter(me); await mustFail("select horsegpt.biz_job_move($1, 'paid')", [job], /HG_NOT_YOURS/);
  await run(b.owner, "biz_job_move", job, "set", "2999-01-01T15:00:00Z", null);
  await mustFail("select horsegpt.biz_job_move($1, 'no_show')", [job], /HG_TOO_SOON/);
  await run(b.owner, "biz_job_move", job, "done", null, null); await run(b.owner, "biz_job_move", job, "paid", null, null);
  await enter(me); await mustFail("select horsegpt.biz_job_move($1, 'off')", [job], /HG_CLOSED/);
  const two = await hired();
  await run(two.me, "biz_job_move", two.job, "off", null, "Horse is lame");
  same((await run(two.b.owner, "biz_jobs_of", two.b.id, null))[0].off_by, "client", "who called it off");
  await enter(two.me); await mustFail("select * from horsegpt.biz_jobs_of($1)", [two.b.id], /HG_NOT_YOURS/);
});

await check("a visit stays private until shared, names only a horse the client named, and goes into the owner's records once", async () => {
  const { b, me, h } = await hired();
  const client = (await run(b.owner, "biz_clients_of", b.id, null))[0];
  same(client.named.map((x) => x.id), [h], "the horse they named");
  const stray = await horse(await person());
  await enter(b.owner);
  await mustFail("select horsegpt.biz_workbook_save($1, $2)", [b.id, JSON.stringify({ client: client.id, kind: "hoof", animal: stray })], /HG_NOT_FOUND/);
  const draft = { client: client.id, kind: "hoof", animal: h, answers: { "Watch for": "Left front" }, next_on: "2999-01-01" };
  const id = await once(b.owner, "biz_workbook_save", b.id, draft);
  same((await run(me, "biz_workbooks_of", null, null)).length, 0, "not shared yet");
  await enter(me); await mustFail("select horsegpt.biz_visit_keep($1, $2)", [id, h], /HG_NOT_FOUND/);
  await run(b.owner, "biz_workbook_save", b.id, { ...draft, id, share: true });
  same((await run(me, "biz_workbooks_of", null, null)).map((w) => [w.id, w.business]), [[id, "Sample Hoof Care"]], "shared");
  await run(me, "biz_visit_keep", id, h);
  await mustFail("select horsegpt.biz_visit_keep($1, $2)", [id, h], /HG_CLOSED/);
  await asOwner(); same((await db.query("select kind, created_by = $2 as mine from horsegpt.care_records where animal_id = $1", [h, me])).rows, [{ kind: "farrier", mine: true }], "in the records as the owner's own");
});

await check("a client the business typed in can't have a visit shared, and gate notes stay with the business", async () => {
  const [b, other] = [await business(), await business()];
  const c = await once(b.owner, "biz_client_save", b.id, { name: "Sample Barn", gate_note: "Second gate" });
  await mustFail("select horsegpt.biz_workbook_save($1, $2)", [b.id, JSON.stringify({ client: c, kind: "hoof", share: true })], /HG_NOT_A_MEMBER/);
  await enter(other.owner);
  await mustFail("select horsegpt.biz_clients_of($1)", [b.id], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.biz_client_save($1, $2)", [other.id, JSON.stringify({ id: c, name: "Taken" })], /HG_NOT_FOUND/);
});

await finish();
