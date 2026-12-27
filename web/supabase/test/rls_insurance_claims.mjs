// StableCover: stopping the clock, telling the agent, the claim packet, its private link, and quote requests.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";

const policy = async (o) => (await one(`select horsegpt.cover_policy_save(null, $1) id`, [JSON.stringify({ kind_key: "mortality", company: "Sample Mutual", policy_no: "SM-1", premium_cents: 77700, ends_on: "2099-01-01", ...o })])).id;
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const start = async (p) => (await one(`select horsegpt.cover_clock_start($1, 'Colic') id`, [p])).id;
/** Gives a member a page as an insurance agent in the directory. */
const agentPage = async (who, name = "Sample Agency") => { await asOwner(); return (await one(`insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', $1, $2, $3, 'insurance', 'members', 'claimed') returning id`, [`agency-${Math.random().toString(36).slice(2, 10)}`, name, who])).id; };
const block = async (a, b) => { await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [a, b]); };

async function claimWorld() {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await policy({ animal_id: w.dash });
  const claim = (await one(`select horsegpt.cover_clock_told($1, 'phone') id`, [await start(p)])).id;
  const care = (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, title, details) values ($1, 'health', 'vet_visit', 'Belly check', '{"findings":"Tubed and walked","givenBy":"Dr. Sample"}') returning id`, [w.dash])).id;
  const cost = (await one(`insert into horsegpt.expenses (animal_id, kind, amount_cents, vendor) values ($1, 'vet', 45000, 'Sample Vet') returning id`, [w.dash])).id;
  await asOwner();
  const paper = (await one(`insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, source, visibility) values ($1, $2, 'bill.pdf', 'application/pdf', 10, repeat('a', 64), 'other', 'private') returning id`, [w.O.id, `${w.O.id}/bill.pdf`])).id;
  await as("authenticated", w.O.id);
  return { ...w, p, claim, care, cost, paper };
}
const pack = (claim, items, note = null) => db.query(`select horsegpt.cover_packet_set($1, $2, $3)`, [claim, JSON.stringify(items), note]);

await check("telling the insurer stops the clock and writes one claim; 'not a claim' writes none", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await policy({ animal_id: w.dash }), k = await start(p);
  const a = (await one(`select horsegpt.cover_clock_told($1, 'phone') id`, [k])).id, b = (await one(`select horsegpt.cover_clock_told($1, 'phone') id`, [k])).id;
  eq(a, b, "two taps, one claim");
  eq(await rows(`select what, status from horsegpt.money_claims`), [{ what: "Colic", status: "open" }], "the claim");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_id = $1 and status = 'open'`, [k]), 0, "off the calendar");
  const k2 = await start(p);
  await db.query(`select horsegpt.cover_clock_close($1)`, [k2]);
  await mustFail(`select horsegpt.cover_clock_told($1, 'phone')`, [k2], /HG_DONE/);
  const k3 = await start(p);
  await as("authenticated", w.X.id);
  for (const f of [`cover_clock_told($1, 'phone')`, `cover_clock_close($1)`, `cover_agent_tell($1)`]) await mustFail(`select horsegpt.${f}`, [k3], /HG_NOT_FOUND/);
  await mustFail(`update horsegpt.stablecover_clocks set told_at = now()`, [], /permission denied/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.money_policy_drop($1)`, [p]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_table = 'stablecover_clocks' and status = 'open'`), 0, "removing the policy clears its calendar items");
});

await check("the agent hears once, only on a tap, and never across a block", async () => {
  const w = await world(), page = await agentPage(w.X.id);
  await as("authenticated", w.O.id);
  const p = await policy({ animal_id: w.dash, agent_page_id: page }), k = await start(p);
  const heard = async () => { await asOwner(); return cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'insurance_agent_tell'`, [w.X.id]); };
  eq(await heard(), 0, "starting tells nobody else");
  await as("authenticated", w.O.id); await db.query(`select horsegpt.cover_agent_tell($1)`, [k]);
  await mustFail(`select horsegpt.cover_agent_tell($1)`, [k], /HG_DONE/);
  eq(await heard(), 1, "one notice");
  await as("authenticated", w.O.id);
  eq((await one(`select told_at from horsegpt.stablecover_clocks where id = $1`, [k])).told_at, null, "the clock still runs");
  const k2 = await start(p);
  await block(w.X.id, w.O.id);
  await as("authenticated", w.O.id); await mustFail(`select horsegpt.cover_agent_tell($1)`, [k2], /HG_NO_AGENT/);
});

await check("a packet copies the member's own records and refuses anybody else's", async () => {
  const w = await claimWorld();
  await pack(w.claim, [{ kind: "care", ref: w.care }, { kind: "cost", ref: w.cost }, { kind: "paper", ref: w.paper }], "Please call me");
  const got = await rows(`select kind, title, words, amount_cents::int c from horsegpt.stablecover_packet_items order by position`);
  eq(got, [{ kind: "care", title: "Belly check", words: "Findings: Tubed and walked\nGiven By: Dr. Sample", c: null }, { kind: "cost", title: "Sample Vet", words: null, c: 45000 }, { kind: "paper", title: "bill.pdf", words: null, c: null }], "copied");
  const theirs = (await (async () => { await as("authenticated", w.C.id); return one(`insert into horsegpt.expenses (kind, amount_cents) values ('vet', 5) returning id`); })()).id;
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.cover_packet_set($1, $2, null)`, [w.claim, JSON.stringify([{ kind: "cost", ref: theirs }])], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.cover_packet_set($1, $2, null)`, [w.claim, JSON.stringify([{ kind: "care", ref: w.rio }])], /HG_NOT_YOURS/);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_packet_items`), 3, "a refused save keeps the old packet");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_packet_items`), 0, "a stranger reads none");
  await mustFail(`select horsegpt.cover_packet_set($1, '[]', null)`, [w.claim], /HG_NOT_FOUND/);
});

await check("a private link opens only through the server, without the premium, until it is stopped, ends or is switched off", async () => {
  const w = await claimWorld();
  await mustFail(`select horsegpt.cover_link_make($1)`, [w.claim], /HG_OFF/);
  await flag("insurance_packet_links", true); await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.cover_link_make($1)`, [w.claim], /HG_EMPTY/);
  await pack(w.claim, [{ kind: "care", ref: w.care }, { kind: "paper", ref: w.paper }]);
  const code = (await one(`select horsegpt.cover_link_make($1) c`, [w.claim])).c;
  await mustFail(`select code_hash from horsegpt.stablecover_packet_links`, [], /permission denied/);
  await mustFail(`select horsegpt.cover_by_link($1, 'v')`, [code], /permission denied/);
  await as("authenticated", w.X.id); await mustFail(`select horsegpt.cover_link_make($1)`, [w.claim], /HG_NOT_FOUND/);
  const open = async (c) => { await as("service_role"); return (await one(`select horsegpt.cover_by_link($1, 'v') r`, [c])).r; };
  const r = await open(code);
  eq([r.company, r.policy_no, r.horse, r.items.length, r.items[1].path], ["Sample Mutual", "SM-1", "SAMPLE BRISK ARROW", 2, `${w.O.id}/bill.pdf`], "the packet");
  eq(JSON.stringify(r).includes("77700") || JSON.stringify(r).includes(w.O.id + '"'), false, "no premium and no account id by itself");
  eq(await open("0".repeat(64)), null, "a wrong code");
  await asOwner(); await db.query(`update horsegpt.uploads set status = 'undone' where id = $1`, [w.paper]);
  eq((await open(code)).items[1].path, null, "a removed paper no longer opens");
  await flag("insurance_packet_links", false); eq(await open(code), null, "switched off");
  await flag("insurance_packet_links", true); await as("authenticated", w.O.id);
  const newer = (await one(`select horsegpt.cover_link_make($1) c`, [w.claim])).c;
  eq(await open(code), null, "a new link ends the old one");
  await asOwner(); await db.query(`update horsegpt.stablecover_packet_links set ends_at = now()`);
  eq(await open(newer), null, "ended");
  await as("authenticated", w.O.id); await db.query(`select horsegpt.cover_link_stop($1)`, [w.claim]);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_packet_links`), 0, "stopped");
});

await check("an under-18 can print a packet but can't make a public link or ask for a quote", async () => {
  const w = await claimWorld(), page = await agentPage(w.X.id);
  await flag("insurance_packet_links", true); await flag("insurance_quotes", true);
  // Nobody can change a birthday by hand, so the test puts it in under the guard.
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + 400 where user_id = $1`, [w.O.id]);
  await db.query(`set local session_replication_role = origin`);
  await as("authenticated", w.O.id);
  await pack(w.claim, [{ kind: "cost", ref: w.cost }]);
  await mustFail(`select horsegpt.cover_link_make($1)`, [w.claim], /HG_ADULTS/);
  await mustFail(`select horsegpt.cover_quote_send($1)`, [JSON.stringify({ agent_page_id: page, kind_key: "mortality", reach: "555-0100" })], /HG_ADULTS/);
});

await check("a quote request sends only the ticked facts to one agent, who answers once", async () => {
  const w = await world(), page = await agentPage(w.X.id);
  await asOwner(); await db.query(`update horsegpt.animals set breed = 'Quarter Horse', foal_year = 2015 where id = $1`, [w.dash]);
  const ask = (o = {}) => one(`select horsegpt.cover_quote_send($1) id`, [JSON.stringify({ agent_page_id: page, animal_id: w.dash, kind_key: "mortality", covers_cents: 1500000, share: ["breed", "foal_year"], reach: "555-0100", ...o })]);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.cover_quote_send('{}')`, [], /HG_OFF/);
  await flag("insurance_quotes", true); await as("authenticated", w.O.id);
  const { id } = await ask();
  eq((await one(`select facts from horsegpt.stablecover_quotes`)).facts, { breed: "Quarter Horse", foal_year: "2015" }, "no name, because it wasn't ticked");
  await mustFail(`select horsegpt.cover_quote_send($1)`, [JSON.stringify({ agent_page_id: page, kind_key: "mortality", reach: "555-0100" })], /HG_DONE/);
  await mustFail(`select horsegpt.cover_quote_send($1)`, [JSON.stringify({ agent_page_id: w.barn, kind_key: "mortality", reach: "555-0100" })], /HG_NO_AGENT/);
  await mustFail(`select horsegpt.cover_quote_send($1)`, [JSON.stringify({ agent_page_id: page, animal_id: w.rio, kind_key: "theft", reach: "555-0100" })], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.cover_quote_answer($1, true, 'x', 1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_quotes`), 0, "other members see none");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_quotes`), 1, "the agent sees it");
  await db.query(`select horsegpt.cover_quote_answer($1, true, 'About 3 percent a year', 45000)`, [id]);
  await mustFail(`select horsegpt.cover_quote_answer($1, false, null, null)`, [id], /HG_DONE/);
  await mustFail(`select horsegpt.cover_quote_close($1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  eq(await one(`select status, premium_cents::int c from horsegpt.stablecover_quotes`), { status: "answered", c: 45000 }, "answered");
  await db.query(`select horsegpt.cover_quote_close($1)`, [id]);
  await block(w.O.id, w.X.id);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_quotes`), 0, "a blocked agent sees nothing more");
  await as("authenticated", w.O.id); await mustFail(`select horsegpt.cover_quote_send($1)`, [JSON.stringify({ agent_page_id: page, kind_key: "theft", reach: "555-0100" })], /HG_NO_AGENT/);
});

await check("the daily limit on quote requests holds", async () => {
  const w = await world(), page = await agentPage(w.X.id), other = await agentPage(w.C.id, "Other Agency");
  await flag("insurance_quotes", true); await db.query(`update horsegpt.system_settings set value = '1' where key = 'insurance_quotes_per_day'`);
  await as("authenticated", w.O.id);
  const q = (page_id) => JSON.stringify({ agent_page_id: page_id, kind_key: "farm", reach: "555-0100" });
  await db.query(`select horsegpt.cover_quote_send($1)`, [q(page)]);
  await mustFail(`select horsegpt.cover_quote_send($1)`, [q(other)], /HG_RATE_LIMIT/);
});

await finish();
