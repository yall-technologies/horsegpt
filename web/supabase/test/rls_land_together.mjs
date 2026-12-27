// Households, circles and pet sits over time: a teen is there only while their linked parent is, a linked parent sees what the teen may see, and what people share outlives the account that started it.
import { finish } from "./harness/rls-harness.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { add, asOwner, assert, check, db, member, one, refused, rows, signedIn } from "./harness/land-helpers.mjs";

const teen = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const HOME_WAYS = {
  "the parent leaves": async (p) => { await signedIn(p.parent); await db.query("select horsegpt.home_answer($1, false)", [p.id.parent]); },
  "the parent is taken out": async (p) => { await signedIn(p.owner); assert(await rows("delete from horsegpt.homestead_people where id = $1", [p.id.parent]) === 1, "not taken out"); },
  "the link ends": (p) => unlink(p.parent), "the parent's account is deleted": (p) => gone(p.parent),
};
const unlink = async (parent) => { await asOwner(); await db.query("update horsegpt_lockbox.guardian_links g set ended_at = now() from horsegpt_lockbox.links l where l.link_id = g.guardian_link and l.user_id = $1", [parent]); };
const gone = async (id) => { await asOwner(); await db.query("delete from auth.users where id = $1", [id]); };
const block = async (a, b) => { await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [a, b]); };
const put = async (owner, place, user, role) => (await one("insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role, status) values ($1, $2, $3, 'Test person', $4, 'in') returning id", [owner, place, user, role])).id;
/** An unrelated adult's household with a teen and the teen's linked parent in it. */
async function house() {
  await asOwner(); const p = { owner: await member(), parent: await member(), teen: await teen(), id: {} }; await linkParent(p.parent, p.teen);
  await signedIn(p.owner); p.place = (await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Test house') returning id", [p.owner])).id;
  await asOwner(); p.id.parent = await put(p.owner, p.place, p.parent, "adult"); p.id.teen = await put(p.owner, p.place, p.teen, "kid");
  await signedIn(p.owner); p.list = (await add("homestead_lists", { place_id: p.place, name: "Words from the owner" })).id; return p;
}
/** An unrelated adult's circle with a teen and the teen's linked parent in it. */
async function circle() {
  await asOwner(); const p = { owner: await member(), parent: await member(), teen: await teen() }; await linkParent(p.parent, p.teen);
  await signedIn(p.owner); p.circle = (await one("select horsegpt.ag_circle_new('Test circle') as id")).id; const { connection_code: code } = await one("select connection_code from horsegpt.open_ag_circles where id = $1", [p.circle]);
  await add("open_ag_circle_items", { circle_id: p.circle, title: "Words from the owner" });
  for (const who of ["parent", "teen"]) { await signedIn(p[who]); await one("select horsegpt.ag_circle_join($1)", [code]); }
  return p;
}
const activity = async (p) => { await signedIn(p.parent); return (await db.query("select kind, detail from horsegpt.guardian_teen_activity($1)", [p.teen])).rows; };
const has = (got, kind, words) => got.some((r) => r.kind === kind && r.detail.includes(words));
const ITEM = "insert into horsegpt.homestead_items (place_id, list_id, body) values ($1, $2, 'x')", SHARE = "insert into horsegpt.open_ag_circle_items (circle_id, title) values ($1, 'x')";

for (const [way, go] of Object.entries(HOME_WAYS)) await check(`Homestead: once ${way}, the teen can't read or write there any more`, async () => {
  const p = await house(); await signedIn(p.teen); await db.query(ITEM, [p.place, p.list]); assert(await rows("select 1 from horsegpt.homestead_lists") === 1, "they couldn't read it before");
  await go(p); await signedIn(p.teen); for (const t of ["lists", "items", "places"]) assert(await rows(`select 1 from horsegpt.homestead_${t}${t === "items" ? " where owner_id <> auth.uid()" : ""}`) === 0, `still reads ${t}`);
  await refused(ITEM, [p.place, p.list], /row-level security/);
});

await check("Homestead: an adult can't stay in a teen's own household without the teen's linked parent", async () => {
  await asOwner(); const p = { parent: await member(), other: await member(), teen: await teen() }; await linkParent(p.parent, p.teen);
  await signedIn(p.teen); const { id: place } = await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Teen place') returning id", [p.teen]), l = await add("homestead_lists", { place_id: place, name: "Test" });
  await asOwner(); await put(p.teen, place, p.parent, "adult"); await put(p.teen, place, p.other, "adult");
  await signedIn(p.other); assert(await rows("select 1 from horsegpt.homestead_lists") === 1, "in with the parent");
  await unlink(p.parent); await signedIn(p.other); assert(await rows("select 1 from horsegpt.homestead_lists") === 0, "the adult still reads"); await refused(ITEM, [place, l.id], /row-level security/);
  await signedIn(p.teen); assert(await rows("select 1 from horsegpt.homestead_lists") === 1, "the teen lost their own");
});

await check("Homestead: saying yes late, after the parent has gone, lets no teen in", async () => {
  const p = await house(); await asOwner(); await db.query("update horsegpt.homestead_people set status = 'asked' where id = $1", [p.id.teen]); await unlink(p.parent);
  await signedIn(p.teen); await refused("select horsegpt.home_answer($1, true)", [p.id.teen], /HG_PARENT/);
});

for (const way of ["the link ends", "the parent's account is deleted"]) await check(`Open Ag: once ${way}, the teen can't read or write in the circle any more, and the others stay`, async () => {
  const p = await circle(); await signedIn(p.teen); await db.query(SHARE, [p.circle]); assert(await rows("select 1 from horsegpt.open_ag_circles") === 1, "they couldn't read it before");
  await HOME_WAYS[way](p); await signedIn(p.teen); assert(await rows("select 1 from horsegpt.open_ag_circles") === 0 && await rows("select 1 from horsegpt.open_ag_circle_items") === 0 && await rows("select * from horsegpt.ag_circle_names($1)", [p.circle]) === 0, "still reads");
  await refused(SHARE, [p.circle], /row-level security/); await signedIn(p.owner); assert(await rows("select 1 from horsegpt.open_ag_circle_items") === 2, "the owner lost it");
});

await check("a linked parent sees what a teen writes and reads in Homestead, but no bill, and nothing new once the teen is out", async () => {
  await asOwner(); const p = { parent: await member(), teen: await teen(), friend: await teen() }; await linkParent(p.parent, p.teen);
  await signedIn(p.friend); const { id: place } = await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Teen place') returning id", [p.friend]);
  await asOwner(); const me = await put(p.friend, place, p.teen, "adult");
  await signedIn(p.teen); const l = await add("homestead_lists", { place_id: place, name: "Meet at the creek" }); await add("homestead_items", { place_id: place, list_id: l.id, body: "Bring the truck" });
  await add("homestead_meals", { place_id: place, on_date: "2027-01-05", dish: "Test chili" }); await add("homestead_chores", { place_id: place, title: "Test feed", due_on: "2027-01-05" }); await add("homestead_dates", { place_id: place, title: "Test party", due_on: "2027-01-05" });
  await add("homestead_rides", { place_id: place, rider_id: me, title: "Test school", on_date: "2099-01-05", pick_up_place: "North gate" });
  await signedIn(p.friend); await add("homestead_lists", { place_id: place, name: "Words from the friend" });
  const got = await activity(p); for (const w of ["Meet at the creek", "Bring the truck", "Test chili", "Test feed", "Test party", "North gate"]) assert(has(got, "group_message", w), `missing: ${w}`);
  assert(has(got, "group_message_received", "Words from the friend"), "what the friend wrote");
  const h = await house(); await signedIn(h.owner); await add("homestead_dates", { place_id: h.place, kind: "bill", title: "Private power bill", due_on: "2027-01-05" });
  const now = await activity(h); assert(has(now, "group_message_received", "Words from the owner") && !now.some((r) => r.detail.includes("Private power bill")), "the adults' bill is on the page");
  await signedIn(h.parent); await db.query("select horsegpt.home_answer($1, false)", [h.id.parent]); assert(!(await activity(h)).some((r) => r.detail.includes("Words from the owner")), "words from a household the teen isn't in");
});

await check("the parent's page never shows what the teen may no longer read: a member who blocked them, a sit that was stopped or hasn't started", async () => {
  const p = await circle(); assert(has(await activity(p), "group_message_received", "Words from the owner"), "before the block"); await block(p.owner, p.teen); assert(!has(await activity(p), "group_message_received", "Words from the owner"), "after the block");
  await asOwner(); const { id: pet } = await one("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind) values ($1, 'Test Dog', 'Dog') returning id", [p.parent]);
  const { id: sit } = await one("insert into horsegpt.barnpets_sits (owner_id, sitter_id, pet_ids, starts_on, ends_on, house_notes, reach_me) values ($1, $2, array[$3::uuid], current_date - 1, current_date + 5, 'Key under the mat', '555-0100') returning id", [p.parent, p.teen, pet]);
  assert(has(await activity(p), "direct_message_received", "Key under the mat"), "while it is on");
  const never = async (why, set) => { await asOwner(); await db.query(`update horsegpt.barnpets_sits set ${set} where id = $1`, [sit]); const got = JSON.stringify(await activity(p)); assert(!got.includes("Key under the mat") && !got.includes("555-0100"), why); };
  await never("before the first day", "starts_on = current_date + 3"); await never("after it was stopped", "starts_on = current_date - 1, stopped_at = now()"); await never("after the last day", "starts_on = current_date - 9, ends_on = current_date - 5, stopped_at = null");
});

await check("a blocked sitter reads nothing: not the sit, not the care sheet, not the coming days", async () => {
  await asOwner(); const p = { owner: await member(), sitter: await member() }; await signedIn(p.owner); const pet = await add("barnpets_animals", { owner_id: p.owner, name: "Test dog", pet_kind: "Dog", visibility: "private" }); await add("barnpets_private", { pet_id: pet.id, feed_notes: "Two cups" });
  await asOwner(); for (const from of [-1, 2]) await db.query("insert into horsegpt.barnpets_sits (owner_id, sitter_id, pet_ids, starts_on, ends_on, house_notes) values ($1, $2, array[$3::uuid], current_date + $4::int, current_date + 5, 'Test notes')", [p.owner, p.sitter, pet.id, from]);
  const sees = async () => { await signedIn(p.sitter); return [await rows("select 1 from horsegpt.barnpets_sits"), await rows("select 1 from horsegpt.barnpets_private"), await rows("select * from horsegpt.pet_sits_ahead()"), (await one("select horsegpt.pet_can($1, 'care') as c", [pet.id])).c]; };
  assert(JSON.stringify(await sees()) === "[1,1,1,true]", `before: ${JSON.stringify(await sees())}`); await block(p.owner, p.sitter); assert(JSON.stringify(await sees()) === "[0,0,0,false]", `after: ${JSON.stringify(await sees())}`);
});

await check("a household goes to another adult in it when its owner's account is deleted, with everything in it; with no other adult it goes too", async () => {
  await asOwner(); const p = { owner: await member(), second: await member(), third: await member(), alone: await member() };
  await signedIn(p.owner); const { id: place } = await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Test house') returning id", [p.owner]);
  await asOwner(); await put(p.owner, place, p.second, "adult"); await put(p.owner, place, p.third, "adult"); await db.query("update horsegpt.homestead_people set created_at = now() - interval '1 day' where place_id = $1 and user_id = $2", [place, p.second]);
  await signedIn(p.owner); await add("homestead_lists", { place_id: place, name: "Owner's list" }); await signedIn(p.third); const l = await add("homestead_lists", { place_id: place, name: "Third's list" }); await db.query(ITEM, [place, l.id]);
  await signedIn(p.alone); const { id: lone } = await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Alone') returning id", [p.alone]);
  await gone(p.owner); await gone(p.alone); assert((await one("select owner_id from horsegpt.homestead_places where id = $1", [place]))?.owner_id === p.second, "who has it now"); assert(await rows("select 1 from horsegpt.homestead_places where id = $1", [lone]) === 0, "an empty household stayed");
  assert(await rows("select 1 from horsegpt.notifications where user_id = $1 and kind = 'household_yours'", [p.second]) === 1, "not told");
  for (const who of ["second", "third"]) { await signedIn(p[who]); assert(await rows("select 1 from horsegpt.homestead_lists where place_id = $1", [place]) === 2 && await rows("select 1 from horsegpt.homestead_items") === 1, `${who} lost a list`); }
  await signedIn(p.second); assert(await rows("update horsegpt.homestead_places set place_label = 'Ours' where id = $1", [place]) === 1, "the new owner can't change it"); await db.query("update horsegpt.homestead_places set owner_id = $2 where id = $1", [place, p.third]); assert((await one("select owner_id from horsegpt.homestead_places where id = $1", [place])).owner_id === p.second, "it can be handed over by hand");
});

await check("a circle goes to another adult in it when its owner's account is deleted, never to a teen, and closes when nobody is left to run it", async () => {
  const p = await circle(); await gone(p.owner); assert((await one("select owner_user_id from horsegpt.open_ag_circles where id = $1", [p.circle])).owner_user_id === p.parent, "who runs it"); await signedIn(p.parent);
  await db.query("select horsegpt.ag_circle_change($1, 'new_code')", [p.circle]); assert(await rows("select 1 from horsegpt.open_ag_circles where id = $1", [p.circle]) === 1, "the new owner can't see it");
  await gone(p.parent); const x = await one("select status from horsegpt.open_ag_circles where id = $1", [p.circle]); assert(x.status === "closed", JSON.stringify(x));
});

await check("a lost pet of someone under 18: an adult who saw it writes to the linked parent, never to the teen; a grown-up's pet goes to its owner", async () => {
  await asOwner(); const p = { parent: await member(), teen: await teen(), finder: await member(), other: await member(), alone: await teen() }; await linkParent(p.parent, p.teen);
  const lost = async (who) => { await asOwner(); return (await one("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind, lost_at, lost_place) values ($1, 'Test Dog', 'Dog', now(), 'Test Road') returning id", [who])).id; };
  const tell = async (pet, who = p.finder) => { await signedIn(who); return (await db.query("select * from horsegpt.pet_lost_contact($1)", [pet])).rows; };
  const kids = await lost(p.teen), a = await tell(kids); assert(a.length === 1 && a[0].user_id === p.parent && a[0].is_parent, JSON.stringify(a));
  const b = await tell(await lost(p.other)); assert(b.length === 1 && b[0].user_id === p.other && !b[0].is_parent, JSON.stringify(b)); assert((await tell(await lost(p.alone))).length === 0, "a teen with no parent");
  await asOwner(); await db.query("update horsegpt.barnpets_animals set found_at = now() where id = $1", [kids]); assert((await tell(kids)).length === 0, "after it is home");
  const again = await lost(p.teen); await block(p.teen, p.finder); assert((await tell(again)).length === 0, "someone the teen blocked reaches the parent");
});
await finish();
