// StableCover: what may leave the app about somebody else's horse, young members and agents, the daily limit on notices, and what stays when an account or a horse goes.
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const joined = async () => { await asOwner(); return member(); };

const save = async (o, id = null) => (await one(`select horsegpt.cover_policy_save($1, $2) id`, [id, JSON.stringify({ kind_key: "mortality", company: "Sample Mutual", ends_on: "2099-01-01", ...o })])).id;
const flag = async (key) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = $1`, [key]); };
const start = async (p) => (await one(`select horsegpt.cover_clock_start($1, 'Colic') id`, [p])).id;
const told = async (p) => (await one(`select horsegpt.cover_clock_told($1, 'phone') id`, [await start(p)])).id;
const care = async (animal, title = "Belly check") => (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, title, details) values ($1, 'health', 'vet_visit', $2, '{"findings":"Tubed and walked"}') returning id`, [animal, title])).id;
const cost = async (o = {}) => (await one(`insert into horsegpt.expenses (kind, amount_cents, vendor, barn_id) values ('vet', 45000, 'Sample Vet', $1) returning id`, [o.barn ?? null])).id;
const pack = (claim, items) => db.query(`select horsegpt.cover_packet_set($1, $2, null)`, [claim, JSON.stringify(items)]);
const link = async (claim) => (await one(`select horsegpt.cover_link_make($1) c`, [claim])).c;
const open = async (code) => { await as("service_role"); return (await one(`select horsegpt.cover_by_link($1, 'v') r`, [code])).r; };
const inPacket = () => rows(`select kind, title from horsegpt.stablecover_packet_items order by position`);
const agentPage = async (who) => { await asOwner(); return (await one(`insert into horsegpt.profiles (kind, slug, name, owner_id, service_kind, visibility, claim_status) values ('business', $1, 'Sample Agency', $2, 'insurance', 'members', 'claimed') returning id`, [`agency-${Math.random().toString(36).slice(2, 10)}`, who])).id; };
/** Money access for the barn's manager, and the owner's horse on the barn's list. */
const manage = async (w, on = true) => { await asOwner(); await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, added_by) select $1, $2, $3 where not exists (select 1 from horsegpt.barn_horses where barn_id = $1 and animal_id = $2)`, [w.barn, w.dash, w.O.id]); await db.query(`update horsegpt.barn_members set can_see_money = $3 where barn_id = $1 and user_id = $2`, [w.barn, w.M.id, on]); };
// Nobody can change a birthday by hand, so the test puts it in under the guard.
const young = async (who) => { await asOwner(); await db.query(`set local session_replication_role = replica`); await db.query(`update horsegpt.accounts set adult_on = current_date + 700 where user_id = $1`, [who]); await db.query(`set local session_replication_role = origin`); };
const sell = async (animal, to) => { await asOwner(); await db.query(`set local session_replication_role = replica`); await db.query(`update horsegpt.animals set owner_id = $2, farm_id = null where id = $1`, [animal, to]); await db.query(`set local session_replication_role = origin`); };

await check("an agent hears a horse's name only from a policy whose keeper owns the horse", async () => {
  const w = await world(), agent = await joined(), page = await agentPage(agent.id);
  const heard = async () => { await asOwner(); return (await one(`select title || ' ' || body t from horsegpt.notifications where user_id = $1 and kind = 'insurance_agent_tell' order by created_at desc, id limit 1`, [agent.id])).t; };
  const tell = async (who, o) => { await as("authenticated", who.id); const k = await start(await save({ agent_page_id: page, ...o })); await db.query(`select horsegpt.cover_agent_tell($1)`, [k]); const t = await heard(); await asOwner(); await db.query(`delete from horsegpt.notifications where user_id = $1`, [agent.id]); return t; };
  eq((await tell(w.O, { animal_id: w.rio, barn_id: w.barn })).includes("RIO GRANDE JET"), false, "a barn's policy on a client's horse");
  await asOwner(); await db.query(`update horsegpt.animals set visibility = 'members' where id = $1`, [w.rio]);
  eq((await tell(w.X, { animal_id: w.rio })).includes("RIO GRANDE JET"), false, "somebody who can only look at the horse");
  ok((await tell(w.C, { animal_id: w.rio })).includes("RIO GRANDE JET"), "its owner names it");
  ok((await tell(w.O, { animal_id: w.dash, barn_id: w.barn })).includes("SAMPLE BRISK ARROW"), "a barn owner names their own");
  await as("authenticated", w.O.id); const k = await start(await save({ agent_page_id: page, animal_id: w.dash }));
  await sell(w.dash, w.X.id);
  await as("authenticated", w.O.id); await db.query(`select horsegpt.cover_agent_tell($1)`, [k]);
  eq((await heard()).includes("SAMPLE BRISK ARROW"), false, "not after a sale");
});

await check("care records go on a private link only from the horse's owner", async () => {
  const w = await world(); await manage(w); await flag("insurance_packet_links");
  await as("authenticated", w.C.id); const theirs = await care(w.rio);
  await as("authenticated", w.O.id);
  const claim = await told(await save({ animal_id: w.rio, barn_id: w.barn })), bill = await cost({ barn: w.barn });
  await pack(claim, [{ kind: "care", ref: theirs }, { kind: "cost", ref: bill }]);
  eq((await inPacket()).length, 2, "the barn may read and print it");
  await mustFail(`select horsegpt.cover_link_make($1)`, [claim], /HG_NOT_YOURS/);
  await pack(claim, [{ kind: "cost", ref: bill }]);
  const code = await link(claim), r = await open(code);
  eq([r.horse, r.items.map((i) => i.kind)], [null, ["cost"]], "without it the link works, and doesn't name the client's horse");
  await as("authenticated", w.O.id); await pack(claim, [{ kind: "care", ref: theirs }, { kind: "cost", ref: bill }]);
  eq((await open(code)).items.map((i) => i.kind), ["cost"], "a record added later doesn't show on it");
  // A helper with the barn's money can't do it with the barn owner's horse either.
  await as("authenticated", w.O.id);
  const own = await told(await save({ animal_id: w.dash, barn_id: w.barn })), mine = await care(w.dash);
  await pack(own, [{ kind: "care", ref: mine }]);
  await as("authenticated", w.M.id); await mustFail(`select horsegpt.cover_link_make($1)`, [own], /HG_NOT_YOURS/);
  await as("authenticated", w.O.id); eq((await open(await link(own))).items.length, 1, "its owner can");
});

await check("a private link checks the horse and the barn's money again each time it opens", async () => {
  const w = await world(); await manage(w); await flag("insurance_packet_links");
  await as("authenticated", w.O.id);
  const claim = await told(await save({ animal_id: w.dash })), rec = await care(w.dash), bill = await cost();
  await pack(claim, [{ kind: "care", ref: rec }, { kind: "cost", ref: bill }]);
  const code = await link(claim);
  eq((await open(code)).items.map((i) => i.kind), ["care", "cost"], "while they own the horse");
  // Pointing the policy at another horse of theirs doesn't open a record about a horse that is gone.
  await as("authenticated", w.O.id); const other = (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE OTHER', 'private') returning id`)).id;
  await sell(w.dash, w.X.id);
  let r = await open(code);
  eq([r.horse, r.items.map((i) => i.kind)], [null, ["cost"]], "after a sale");
  await asOwner(); await db.query(`update horsegpt.stablecover_policies set horse_uuid = $1 where owner_id = $2`, [other, w.O.id]);
  r = await open(code);
  eq([r.horse, r.items.map((i) => i.kind)], ["SAMPLE OTHER", ["cost"]], "a different horse on the policy");
  await asOwner(); await db.query(`delete from horsegpt.care_records where id = $1`, [rec]);
  eq((await open(code)).items.map((i) => i.kind), ["cost"], "also once the record itself is gone");
  // The barn's manager makes a link, then loses the barn's money access.
  await as("authenticated", w.M.id);
  const barns = await told(await save({ barn_id: w.barn, kind_key: "farm" }));
  await pack(barns, [{ kind: "cost", ref: await cost({ barn: w.barn }) }]);
  const second = await link(barns);
  eq((await open(second)).items.length, 1, "with money access");
  await manage(w, false);
  eq(await open(second), null, "without it the link is closed");
});

await check("the messages rule for young members holds for notices to agents, quote requests and answers", async () => {
  const w = await world(), agent = await joined(), page = await agentPage(agent.id);
  await flag("insurance_quotes");
  const ask = (kind) => JSON.stringify({ agent_page_id: page, kind_key: kind, words: "Sample words", reach: "555-0100" });
  await as("authenticated", w.O.id);
  const p = await save({ agent_page_id: page }), k = await start(p);
  const { id: q } = await one(`select horsegpt.cover_quote_send($1) id`, [ask("farm")]);
  await young(agent.id);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.cover_agent_tell($1)`, [k], /HG_NO_AGENT/);
  await mustFail(`select horsegpt.cover_quote_send($1)`, [ask("theft")], /HG_NO_AGENT/);
  await as("authenticated", agent.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_quotes`), 0, "a young agent reads no adult's request");
  await mustFail(`select horsegpt.cover_quote_answer($1, true, 'Yes', 1)`, [q], /HG_NOT_FOUND/);
  await as("authenticated", agent.id); await mustFail(`select horsegpt.cover_quote_answer($1, false, null, null)`, [q], /HG_NOT_FOUND/);
  // And the other way: a young member, an adult agent.
  const grown = await joined(), theirs = await agentPage(grown.id);
  await as("authenticated", w.X.id); const k2 = await start(await save({ agent_page_id: theirs }));
  await young(w.X.id);
  await as("authenticated", w.X.id); await mustFail(`select horsegpt.cover_agent_tell($1)`, [k2], /HG_NO_AGENT/);
  await asOwner(); eq(await cnt(`select count(*) n from horsegpt.notifications where kind = 'insurance_agent_tell'`), 0, "nobody heard");
});

await check("notices to agents stop at the day's limit, and removing the policy doesn't start it again", async () => {
  const w = await world(), agent = await joined(), page = await agentPage(agent.id);
  await asOwner(); await db.query(`update horsegpt.system_settings set value = '3' where key = 'insurance_agent_tells_per_day'`);
  await as("authenticated", w.O.id);
  for (let i = 0; i < 3; i++) {
    const p = await save({ agent_page_id: page }), k = await start(p);
    await db.query(`select horsegpt.cover_agent_tell($1)`, [k]);
    await db.query(`select horsegpt.cover_clock_close($1)`, [k]);
    if (i === 0) await db.query(`select horsegpt.money_policy_drop($1)`, [p]);
  }
  const k = await start(await save({ agent_page_id: page }));
  await mustFail(`select horsegpt.cover_agent_tell($1)`, [k], /HG_RATE_LIMIT/);
  await asOwner(); eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'insurance_agent_tell'`, [agent.id]), 3, "three and no more");
  await as("authenticated", w.C.id); const own = await start(await save({ agent_page_id: page }));
  await db.query(`select horsegpt.cover_agent_tell($1)`, [own]);
  await asOwner(); await db.query(`update horsegpt.system_settings set value = '0' where key = 'insurance_agent_tells_per_day'`);
  await as("authenticated", w.M.id); const none = await start(await save({ agent_page_id: page }));
  await mustFail(`select horsegpt.cover_agent_tell($1)`, [none], /HG_RATE_LIMIT/);
});

await check("a helper's account is deleted: the barn keeps its cover lines, clocks and packet, with the reminder", async () => {
  const w = await world(); await manage(w);
  await as("authenticated", w.M.id);
  const p = await save({ barn_id: w.barn, animal_id: w.dash, covers: [{ key: "tack" }, { key: "burial" }] });
  const claim = await told(p), k = await start(p);
  await pack(claim, [{ kind: "care", ref: await care(w.dash) }, { kind: "cost", ref: await cost({ barn: w.barn }) }]);
  const own = await save({ covers: [{ key: "theft" }] });
  await asOwner();
  eq((await db.query(`delete from auth.users where id = any($1::uuid[])`, [[w.M.id, w.X.id]])).rowCount, 2, "both accounts went");
  await db.query(`set constraints all immediate`);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_covers where policy_id = $1`, [own]), 0, "what was their own went");
  for (const t of ["covers", "clocks", "packet_items"]) eq((await rows(`select distinct created_by who from horsegpt.stablecover_${t}`)).map((r) => r.who), [w.O.id], `${t} are the owner's now`);
  eq(await cnt(`select count(*) n from horsegpt.event_reminders r join horsegpt.calendar_events e on e.id = r.event_id where e.source_id = $1 and e.status = 'open' and e.created_by = $2 and r.user_id = $2`, [k, w.O.id]), 1, "with its reminder");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.stablecover_covers where policy_id = $1`, [p]), 2, "the owner reads the cover lines");
  eq(await cnt(`select count(*) n from horsegpt.stablecover_clocks where told_at is null`), 1, "the running clock");
  eq((await inPacket()).map((i) => i.kind), ["care", "cost"], "and the packet, also the record that went with the account");
});

await check("the helper and the barn's owner deleted in one step, in either order: nothing stops it", async () => {
  for (const flip of [false, true]) {
    const w = await world(); await manage(w);
    await as("authenticated", w.M.id);
    const p = await save({ barn_id: w.barn, covers: [{ key: "tack" }] }); await start(p);
    await asOwner(); await db.query(`update horsegpt.barn_members set invited_by = null where barn_id = $1`, [w.barn]);
    const ids = flip ? [w.O.id, w.M.id] : [w.M.id, w.O.id];
    eq((await db.query(`delete from auth.users u using (select unnest($1::uuid[]) id offset 0) g where u.id = g.id`, [ids])).rowCount, 2, "both accounts went");
    await db.query(`set constraints all immediate`);
    eq(await cnt(`select count(*) n from horsegpt.stablecover_clocks c left join auth.users u on u.id = c.created_by where u.id is null`), 0, "no clock is left without a person");
    await db.query(`set constraints all deferred`);
  }
});

await check("a copied care record shows only while the reader may read the record, or wrote it", async () => {
  const w = await world();
  await as("authenticated", w.V.id); const vets = await care(w.dash, "Vet's own record");
  await as("authenticated", w.O.id);
  const mine = await care(w.dash, "Owner's record"), claim = await told(await save({ animal_id: w.dash })), bill = await cost();
  await pack(claim, [{ kind: "care", ref: vets }, { kind: "care", ref: mine }, { kind: "cost", ref: bill }]);
  eq((await inPacket()).length, 3, "all of it while the horse is theirs");
  await sell(w.dash, w.X.id);
  await as("authenticated", w.O.id);
  eq((await rows(`select id from horsegpt.care_records where id = $1`, [vets])).length, 0, "the seller can't read the vet's record");
  eq((await inPacket()).map((i) => i.title), ["Owner's record", "Sample Vet"], "nor its copy; their own stays");
  await asOwner(); await db.query(`delete from horsegpt.care_records where id = $1`, [vets]);
  await as("authenticated", w.O.id); eq((await inPacket()).length, 2, "also once the record is gone");
});

await check("a policy keeps its agent when their page is closed, and can still be saved", async () => {
  const w = await world(), agent = await joined(), page = await agentPage(agent.id), other = await agentPage(w.X.id);
  await as("authenticated", w.O.id); const p = await save({ agent_page_id: page });
  await asOwner(); await db.query(`update horsegpt.profiles set visibility = 'private' where id = any($1::uuid[])`, [[page, other]]);
  await as("authenticated", w.O.id);
  await save({ agent_page_id: page, company: "New Mutual" }, p);
  eq(await one(`select company, agent_page_id from horsegpt.stablecover_policies where id = $1`, [p]), { company: "New Mutual", agent_page_id: page }, "saved, agent kept");
  await mustFail(`select horsegpt.cover_policy_save($1, $2)`, [p, JSON.stringify({ kind_key: "farm", agent_page_id: other })], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.cover_policy_save(null, $1)`, [JSON.stringify({ kind_key: "farm", agent_page_id: page })], /HG_NOT_FOUND/);
});

await check("the horses to ask about are the ones a member owns, also with a share", async () => {
  const w = await world();
  const mine = async (who) => { await as("authenticated", who); return (await rows(`select id from horsegpt.cover_own_horses()`)).map((r) => r.id); };
  eq([await mine(w.O.id), await mine(w.C.id), await mine(w.M.id)], [[w.dash], [w.rio], []], "the owner's own, not a client's, and none for a manager");
  await asOwner(); await db.query(`insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps) values ($1, $2, 2500)`, [w.rio, w.X.id]);
  eq(await mine(w.X.id), [w.rio], "a co-owner's, also when its page is private");
  await asOwner(); await db.query(`update horsegpt.horse_ownership_shares set status = 'ended' where user_id = $1`, [w.X.id]);
  eq(await mine(w.X.id), [], "not once the share ended");
  await as("anon"); await mustFail(`select * from horsegpt.cover_own_horses()`, [], /permission denied/);
});

await finish();
