// Open Ag: what is shared in a circle stays with the people in it, a child is only there with their linked parent, and a partner key is shown once and stopped by its own member.
import { finish } from "./harness/rls-harness.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { add, as, asOwner, assert, check, db, member, one, refused, rows, signedIn } from "./harness/land-helpers.mjs";

const NEW = "select horsegpt.ag_circle_new($1) as id", JOIN = "select horsegpt.ag_circle_join($1) as id", LEAVE = "select horsegpt.ag_circle_leave($1, $2)", CHANGE = "select horsegpt.ag_circle_change($1, $2) as r";
const HASH = "a".repeat(64), REASON = "Test reason that is long enough";
const people = async (...names) => {
  await asOwner(); const p = {};
  for (const n of names) p[n] = n === "kid" ? await member({ is_18_plus: false, birth_date: birthDate(15) }) : await member();
  return p;
};
const circle = async (who, name = "Test circle") => { await signedIn(who); const { id } = await one(NEW, [name]); return one("select id, connection_code, status from horsegpt.open_ag_circles where id = $1", [id]); };
const join = async (who, code) => { await signedIn(who); return (await one(JOIN, [code])).id; };
const inside = async (c) => { await asOwner(); return rows("select 1 from horsegpt.open_ag_circle_people where circle_id = $1", [c.id]); };
const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, value]); };

await check("only the people in a circle see it, who is in it and what is shared; a stranger and a signed-out caller see nothing", async () => {
  const p = await people("owner", "friend", "stranger"), c = await circle(p.owner);
  assert(/^[A-HJ-NP-Z2-9]{6}$/.test(c.connection_code), c.connection_code);
  assert(await join(p.friend, ` ${c.connection_code.slice(0, 3).toLowerCase()}-${c.connection_code.slice(3)} `) === c.id, "the code with a dash and small letters");
  const item = await add("open_ag_circle_items", { circle_id: c.id, title: "Test hay price", url: "https://example.org/hay" });
  for (const [who, n] of [["owner", 1], ["friend", 1], ["stranger", 0]]) {
    await signedIn(p[who]);
    for (const [t, col] of [["open_ag_circles", "id"], ["open_ag_circle_items", "circle_id"]]) assert(await rows(`select 1 from horsegpt.${t} where ${col} = $1`, [c.id]) === n, `${who} ${t}`);
    assert(await rows("select 1 from horsegpt.open_ag_circle_people where circle_id = $1", [c.id]) === n * 2, `${who} people`);
    assert(await rows("select * from horsegpt.ag_circle_names($1)", [c.id]) === n * 2, `${who} names`);
  }
  await refused("insert into horsegpt.open_ag_circle_items (circle_id, title) values ($1, 'x')", [c.id], /row-level security/);
  await refused("insert into horsegpt.open_ag_circle_people (circle_id) values ($1)", [c.id], /permission denied/);
  assert(await rows("delete from horsegpt.open_ag_circle_items where id = $1", [item.id]) === 0, "a stranger removed it");
  await signedIn(p.friend); await refused("insert into horsegpt.open_ag_circle_items (circle_id, title, owner_id) values ($1, 'x', $2)", [c.id, p.owner], /row-level security/);
  await refused("insert into horsegpt.open_ag_circle_items (circle_id, title, url) values ($1, 'x', 'javascript:alert(1)')", [c.id], /check constraint/);
  await refused("update horsegpt.open_ag_circle_items set title = 'y' where id = $1", [item.id], /permission denied/);
  await signedIn(p.owner); assert(await rows("delete from horsegpt.open_ag_circle_items where id = $1", [item.id]) === 1, "the one who runs it can remove it");
  await as("anon", null); for (const t of ["open_ag_circle_items", "open_ag_circle_people", "open_ag_key_asks"]) await refused(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await refused(JOIN, [c.connection_code], /permission denied/);
});

await check("only the one who runs a circle takes people out, changes the code or closes it; old codes and closed circles let nobody in", async () => {
  const p = await people("owner", "friend", "late"), c = await circle(p.owner); await join(p.friend, c.connection_code);
  await refused(LEAVE, [c.id, p.owner], /HG_NOT_YOURS/); for (const what of ["new_code", "close"]) await refused(CHANGE, [c.id, what], /HG_NOT_FOUND/);
  await signedIn(p.owner); await refused(LEAVE, [c.id, null], /HG_NOT_FOUND/); await db.query(LEAVE, [c.id, p.friend]); assert(await inside(c) === 1, "still in");
  await signedIn(p.friend); assert(await rows("select 1 from horsegpt.open_ag_circles where id = $1", [c.id]) === 0, "still sees it");
  await signedIn(p.owner); const code = (await one(CHANGE, [c.id, "new_code"])).r; assert(code !== c.connection_code, "same code");
  assert(await join(p.friend, c.connection_code) === null, "the old code"); assert(await join(p.friend, code) === c.id, "the new code"); await db.query(LEAVE, [c.id, null]); assert(await inside(c) === 1, "couldn't leave");
  await join(p.friend, code); await signedIn(p.owner); await db.query(CHANGE, [c.id, "close"]); await refused(CHANGE, [c.id, "new_code"], /HG_NOT_FOUND/);
  assert(await join(p.late, code) === null, "joined a closed circle"); await signedIn(p.friend); await refused("insert into horsegpt.open_ag_circle_items (circle_id, title) values ($1, 'x')", [c.id], /row-level security/);
  assert(await rows("select 1 from horsegpt.open_ag_circles where id = $1", [c.id]) === 1, "a closed circle can still be read");
});

await check("a child can't start a circle, joins only one their linked parent is in, and goes when the parent goes", async () => {
  const p = await people("owner", "parent", "kid"), c = await circle(p.owner);
  await signedIn(p.kid); await refused(NEW, ["Test"], /HG_ADULT/); await refused(JOIN, [c.connection_code], /HG_PARENT/);
  await join(p.parent, c.connection_code); await signedIn(p.kid); await refused(JOIN, [c.connection_code], /HG_PARENT/);
  await asOwner(); await linkParent(p.parent, p.kid); assert(await join(p.kid, c.connection_code) === c.id, "with their parent"); assert(await inside(c) === 3, "three in");
  await signedIn(p.parent); await db.query(LEAVE, [c.id, null]); assert(await inside(c) === 1, "the child stayed without their parent");
});

await check("someone blocked by the one who runs it can't join, and codes, people, circles and shares have limits", async () => {
  const p = await people("owner", "blocked", "a", "b"), c = await circle(p.owner);
  await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [p.owner, p.blocked]); assert(await join(p.blocked, c.connection_code) === null, "a blocked member joined");
  await setting("open_ag_circle_people_max", "2"); await join(p.a, c.connection_code); await signedIn(p.b); await refused(JOIN, [c.connection_code], /HG_TOO_MANY/);
  await setting("open_ag_circles_max", "1"); await signedIn(p.owner); await refused(NEW, ["Second"], /HG_TOO_MANY/);
  await setting("open_ag_shares_per_day", "1"); await signedIn(p.a); await add("open_ag_circle_items", { circle_id: c.id, title: "One" }); await refused("insert into horsegpt.open_ag_circle_items (circle_id, title) values ($1, 'Two')", [c.id], /HG_RATE_LIMIT/);
  await setting("open_ag_circle_people_max", "50"); await setting("open_ag_tries_per_day", "2"); await join(p.b, "WRONG1"); await join(p.b, "WRONG2"); assert(await join(p.b, c.connection_code) === null, "a third try got in");
});

await check("an adult asks for a partner key, an admin answers with a reason, the member makes it once and stops it themselves", async () => {
  const p = await people("asker", "stranger", "admin", "kid"); await asOwner(); await db.query("insert into horsegpt.admins (user_id) values ($1)", [p.admin]);
  const ask = "insert into horsegpt.open_ag_key_asks (app_name, what_for) values ('Test app', 'Test use') returning id", ANSWER = "select horsegpt.ag_key_answer($1, $2, $3)", MAKE = "select horsegpt.ag_key_make($1, $2) as id", STOP = "select horsegpt.ag_key_stop($1)";
  await signedIn(p.kid); await refused(ask, [], /row-level security/);
  await signedIn(p.asker); await refused("insert into horsegpt.open_ag_key_asks (app_name, what_for, status) values ('x', 'y', 'yes')", [], /row-level security/);
  const { id } = await one(ask); await refused(ANSWER, [id, true, REASON], /Only an admin/); await refused(MAKE, [id, HASH], /HG_NOT_FOUND/); await refused("update horsegpt.open_ag_key_asks set status = 'yes' where id = $1", [id], /permission denied/);
  await signedIn(p.stranger); assert(await rows("select 1 from horsegpt.open_ag_key_asks where id = $1", [id]) === 0, "a stranger reads the ask");
  await signedIn(p.admin); await refused(ANSWER, [id, true, ""], /HG_BAD_VALUE/); await db.query(ANSWER, [id, true, REASON]); await refused(ANSWER, [id, false, REASON], /HG_NOT_FOUND/); await refused(MAKE, [id, HASH], /HG_NOT_FOUND/);
  await signedIn(p.asker); await refused(MAKE, [id, "plain key"], /HG_BAD_VALUE/); const key = (await one(MAKE, [id, HASH])).id; await refused(MAKE, [id, "b".repeat(64)], /HG_NOT_FOUND/);
  await signedIn(p.stranger); await refused(STOP, [key], /HG_NOT_FOUND/);
  await signedIn(p.asker); assert((await one("select enabled from horsegpt.public_api_keys where id = $1", [key])).enabled, "off at once"); await db.query(STOP, [key]); await refused(STOP, [key], /HG_NOT_FOUND/);
  assert(!(await one("select enabled from horsegpt.public_api_keys where id = $1", [key])).enabled, "still works");
  await asOwner(); assert(await rows("select 1 from horsegpt.audit_log where action = 'open_ag.key_ask' and reason = $1", [REASON]) >= 1, "not logged"); assert(await rows("select 1 from horsegpt.notifications where user_id = $1 and kind = 'partner_key'", [p.asker]) === 1, "not told");
});

await finish();
