// The rulebook lookup and adding a book, run AS the signed-in role. Every check is rolled back. Books here are made up.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_rulebook_search.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, member, admin } from "./harness/chat_support-helpers.mjs";

const part = (heading, body) => ({ heading, body });
const ADD = "select horsegpt.admin_add_knowledge($1, $2, $3, 2026, $4, 'rulebook', $5, $6, $7) as id";
const add = async (org, parts, replaces = null) => (await one(ADD, [
  `${org} test book`, org, `${org} Test Association`, `https://example.test/${org}`, JSON.stringify(parts), "adding a test book", replaces])).id;
const HELD = [part(null, "1.1 The rider goes when called.")];
const find = async (q) => (await db.query("select * from horsegpt.knowledge_search($1)", [q])).rows;
const FILLER = Array.from({ length: 12 }, (_, i) => part("9 Office", `9.${i} The office keeps the member list and the barrel race calendar.`));

await check("a plain question finds the rule although no passage holds every word", async () => {
  const a = await member();
  await as("authenticated", await admin());
  await add("ZQRA", [part("4 Barrel race", "4.1 A knocked barrel adds five seconds to the time."), ...FILLER]);
  await as("authenticated", a);
  const rows = await find("What happens at a ZQRA race when a barrel gets knocked over?");
  expect(rows[0]?.body.startsWith("4.1"), "the rule isn't first");
  expect(rows.every((r) => r.rank >= 25), "a weak match came back");
  expect((await find("saddle fitting")).length === 0, "something was found for nothing");
});
await check("a question that names an association never gets another association's rule", async () => {
  await as("authenticated", await admin());
  await add("ZQRA", [part("4 Barrel race", "4.1 A knocked barrel adds five seconds."), ...FILLER]);
  await add("ZXBA", [part("2 Runs", "2.1 A knocked barrel is a no time."), ...FILLER]);
  const named = await find("ZXBA knocked barrel");
  expect(named.length > 0 && named.every((r) => r.publisher === "ZXBA Test Association"), "another association came back");
  expect(new Set((await find("knocked barrel")).map((r) => r.publisher)).size === 2, "both books should answer when none is named");
});
await check("an odd word doesn't hide the rule, and the word as it was asked comes first", async () => {
  await as("authenticated", await admin());
  await add("ZQRA", [part("4 Gear", "4.1 Nothing is permitted beyond the list."), part("5 Cards", "5.1 A permit costs forty dollars."), part("6 Tack", "6.1 A saddle is needed."), ...FILLER]);
  expect((await find("ZQRA permit"))[0]?.body.startsWith("5.1"), "permitted came before permit");
  expect((await find("ZQRA equipment rowels barbed hackamore"))[0]?.body.startsWith("6.1"), "the odd words hid the rule");
});
await check("with no association named, each book that fits shows its best passages first", async () => {
  await as("authenticated", await admin());
  await add("ZQRA", Array.from({ length: 12 }, (_, i) => part("4 Barrel race", `4.${i} A knocked barrel adds five seconds.`)));
  await add("ZXBA", [part("2 Runs", "2.1 A knocked barrel is a no time, says the long rule on knocked barrels."), ...FILLER]);
  expect(new Set((await find("knocked barrel")).slice(0, 3).map((r) => r.publisher)).size === 2, "one book filled the top");
});
await check("words that mean the same are an Admin setting", async () => {
  await as("authenticated", await admin());
  await add("ZQRA", [part("5 Entries", "5.1 At most 40 events are official."), ...FILLER]);
  expect((await find("ZQRA rodeos"))[0]?.body.startsWith("5.1"), "rodeo didn't find event");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '" , = , rodeo"' where key = 'knowledge_same_words'`);
  await as("authenticated", await admin());
  expect((await find("ZQRA rodeos")).length === 0, "the emptied list still works");
});
await check("a replaced book is kept, not read; the change is in the audit log", async () => {
  const boss = await admin();
  await as("authenticated", boss);
  const old = await add("ZQRA", [part("4 Barrel race", "4.1 A knocked barrel adds ten seconds."), ...FILLER]);
  const now = await add("ZQRA", [part("4 Barrel race", "4.1 A knocked barrel adds five seconds."), ...FILLER], old);
  const rows = await find("ZQRA knocked barrel");
  expect(rows.length > 0 && rows.every((r) => r.source_id === now), "the old book is still read");
  await asOwner();
  expect((await one("select count(*)::int as n from horsegpt.knowledge_chunks where source_id = $1", [old])).n === FILLER.length + 1, "the old book lost its text");
  expect((await one("select count(*)::int as n from horsegpt.audit_log where action = 'knowledge.add' and target_id in ($1, $2)", [old, now])).n === 2, "not logged");
});
await check("only an admin adds a book, and a book without text adds nothing", async () => {
  const a = await member();
  await as("authenticated", a);
  const args = ["Mine", "ZQRA", null, "https://example.test/x", JSON.stringify([part(null, "text")]), "trying it out", null];
  await mustFail(ADD, args, /Only an admin/);
  await as("anon");
  await mustFail(ADD, args, /permission denied/);
  await mustFail("select * from horsegpt.knowledge_search('barrel')", [], /permission denied/);
  await as("authenticated", await admin());
  await add("ZQRA", HELD);
  await mustFail(ADD, ["Again", "ZQRA", "ZQRA Test Association", "https://example.test/ZQRA", JSON.stringify(HELD), "adding it twice", null], /HG_ALREADY_HELD/);
  await mustFail(ADD, args.with(4, "[]"), /no text/);
  await mustFail(ADD, args.with(6, "00000000-0000-4000-8000-000000000000"), /older book is gone/);
});
await finish();
