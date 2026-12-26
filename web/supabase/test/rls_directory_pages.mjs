// Business pages: who may change them, what a visitor sees, finding a pro, suggested fixes and saving (20261225190200). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_directory_pages.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, birthDate } from "./harness/profiles_social-helpers.mjs";
import { business, counts, enter, force, once, person, run, same, val } from "./harness/biz-helpers.mjs";

const hours = [{ dow: 0, start: "00:00", end: "24:00" }, ...[1, 2, 3, 4, 5, 6].map((dow) => ({ dow, start: "00:00", end: "24:00" }))];
const find = async (uid, q) => { await enter(uid); return (await db.query("select * from horsegpt.biz_find($1)", [JSON.stringify(q)])).rows; };

await check("only the business and its admins change a page, and an unclaimed page belongs to nobody", async () => {
  const [{ id, owner }, other, helper] = [await business(), await person(), await person()];
  await enter(other);
  await mustFail("select horsegpt.biz_save($1, '{}')", [id], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.biz_put($1, 'service', '{\"name\":\"Trim\"}')", [id], /HG_NOT_YOURS/);
  await mustFail("insert into horsegpt.biz_details (profile_id) values ($1)", [id], /permission denied/);
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [id, helper]);
  await run(helper, "biz_save", id, { accepting: "yes", tags: ["weekends", "made_up_word"] });
  same((await once(owner, "biz_page", id)).tags, ["weekends"], "only words on the list are kept");
  await force(id, "claim_status", "unclaimed");
  await enter(owner); await mustFail("select horsegpt.biz_save($1, '{}')", [id], /HG_NOT_YOURS/);
});

await check("a visitor sees the page without its private parts, and a mobile pro's address never shows", async () => {
  const { id, owner } = await business("farrier", { accepting: "yes", hours, tz: "America/Denver", address: "1 Sample Rd", phone: "555-0100", goal: "Ten new clients", goal_count: 10, replies: ["Thanks, I'll call you"], hidden_facts: ["phone"] });
  await run(owner, "biz_put", id, "service", { name: "Trim", price_cents: 5000, unit: "horse" });
  await run(owner, "biz_put", id, "paper", { name: "Sample license", number: "A-1", runs_out: "2999-01-01" });
  const visitor = await person();
  let p = await once(visitor, "biz_page", id);
  same([p.runs, p.open_now, p.address, p.phone, p.goal, p.replies, p.services[0].price_cents, p.papers[0].number], [false, true, "1 Sample Rd", null, undefined, undefined, 5000, null], "visitor");
  await run(owner, "biz_save", id, { comes_to_you: true, area_miles: 60 });
  p = await once(visitor, "biz_page", id);
  same([p.address, p.comes_to_you], [null, true], "mobile");
  p = await once(owner, "biz_page", id);
  same([p.address, p.goal, p.papers[0].number], ["1 Sample Rd", "Ten new clients", "A-1"], "owner");
  await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [owner, visitor]);
  same(await once(visitor, "biz_page", id), null, "after a block");
});

await check("limits hold, and one business can't change another's service or photo", async () => {
  const [a, b] = [await business(), await business()];
  await asOwner(); await db.query("update horsegpt.system_settings set value = '1' where key = 'business_services_max'");
  const s = await once(a.owner, "biz_put", a.id, "service", { name: "Trim" });
  await mustFail("select horsegpt.biz_put($1, 'service', '{\"name\":\"More\"}')", [a.id], /HG_LIMIT/);
  await enter(b.owner);
  await mustFail("select horsegpt.biz_put($1, 'service', $2)", [b.id, JSON.stringify({ id: s, name: "Stolen" })], /HG_NOT_FOUND/);
  await mustFail("select horsegpt.biz_put($1, 'photo', $2)", [b.id, JSON.stringify({ path: `${a.owner}/x.jpg` })], /HG_NOT_YOURS/);
  await run(b.owner, "biz_drop", b.id, "service", s);
  same((await once(a.owner, "biz_page", a.id)).services.length, 1, "still there");
});

await check("find a pro filters by distance, a pro's own travel area, words, tags and taking clients", async () => {
  const { id, owner } = await business("farrier", { accepting: "yes", tags: ["weekends"] });
  await run(owner, "biz_put", id, "service", { name: "Glue-on sampleshoes" });
  const me = await person();
  const near = { lat: 40.1, lng: -111 }, far = { lat: 41.2, lng: -111 };
  same((await find(me, { ...near })).map((r) => r.id).includes(id), true, "near");
  same((await find(me, { ...far })).map((r) => r.id).includes(id), false, "83 miles off");
  await run(owner, "biz_save", id, { comes_to_you: true, area_miles: 100 });
  same((await find(me, { ...far })).map((r) => r.id).includes(id), true, "inside their travel area");
  for (const [q, hit] of [[{ q: "sampleshoes" }, true], [{ tag: "weekends", accepting: true, comes: true }, true], [{ tag: "seniors" }, false], [{ kind: "vet" }, false], [{ stars: 4 }, false]]) {
    same((await find(me, q)).some((r) => r.id === id), hit, JSON.stringify(q));
  }
  await run(owner, "biz_save", id, { closed: true });
  same((await find(me, { q: "sampleshoes" })).length, 0, "closed for good");
});

await check("a saved search tells the member once when a business starts taking clients", async () => {
  const { id, owner } = await business();
  const me = await person();
  await run(me, "biz_search_save", "Farriers near me", "kind=farrier&state=UT", "farrier", "UT");
  const told = async () => { await asOwner(); return Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'directory_match'", [me])); };
  for (const accepting of ["yes", "waitlist", "yes"]) await run(owner, "biz_save", id, { accepting });
  same(await told(), 1, "told");
});

await check("a suggested fix changes the page only after the business, or staff for an unclaimed page, says yes", async () => {
  const [{ id, owner }, me, staff] = [await business(), await person(), (await asOwner(), await admin())];
  const fix = await once(me, "biz_edit_suggest", id, "phone", "555-0142", null);
  await mustFail("select horsegpt.biz_edit_decide($1, true)", [fix], /HG_NOT_YOURS/);
  await enter(staff); await mustFail("select horsegpt.biz_edit_decide($1, true)", [fix], /HG_NOT_YOURS/);
  await run(owner, "biz_edit_decide", fix, true);
  same((await once(me, "biz_page", id)).phone, "555-0142", "used");
  const second = await once(me, "biz_edit_suggest", id, "closed", "", null);
  await force(id, "claim_status", "unclaimed");
  await run(staff, "admin_biz_decide", "fix", second, true, "Called them");
  same((await once(me, "biz_page", id)).closed, true, "closed by staff");
  await asOwner(); same(Number(await val("select count(*) from horsegpt.audit_log where action = 'directory_fix_yes'")), 1, "logged");
});

await check("saving a page works for one nobody claimed and copies its phone", async () => {
  const { id } = await business("farrier", { phone: "555-0100" });
  await force(id, "claim_status", "unclaimed");
  const me = await person();
  const v = await once(me, "directory_save", id);
  same(await once(me, "directory_save", id), v, "twice");
  await asOwner(); same(await val("select phone from horsegpt.providers where id = $1", [v]), "555-0100", "phone");
});

await check("a listing taken down stops showing, and only staff can do it", async () => {
  const [{ id }, me, staff] = [await business(), await person(), (await asOwner(), await admin())];
  await force(id, "directory_ref", "sample-9");
  await enter(me); await mustFail("select horsegpt.admin_listing_state('sample-9', 'hidden', null, 'test')", [], /HG_NOT_YOURS/);
  await run(staff, "admin_listing_state", "sample-9", "hidden", null, "Not a horse business");
  same(await once(me, "biz_page", id), null, "gone");
  await enter(me); same((await db.query("select gone from horsegpt.biz_cards(array['sample-9'])")).rows, [{ gone: true }], "the list leaves it out");
  await run(staff, "admin_listing_state", "sample-9", "shown", null, "Put back");
  same(Boolean(await once(me, "biz_page", id)), true, "back");
});

await check("a visitor reads none of the tables behind a page, and a child's name shows as initials", async () => {
  const { id, owner } = await business("farrier", { phone: "555-0100" });
  await run(owner, "biz_put", id, "deal", { title: "Sample deal", ends_on: "2999-01-01" });
  const kid = await person({ is_18_plus: false, birth_date: birthDate(15), first_name: "Sample", last_name: "Kid" });
  same(await counts(kid, ["biz_details", "biz_services", "biz_papers", "biz_deals", "biz_counts", "biz_edits"]), { biz_details: 0, biz_services: 0, biz_papers: 0, biz_deals: 0, biz_counts: 0, biz_edits: 0 }, "nothing");
  await asOwner(); same(await val("select horsegpt.biz_name($1)", [kid]), "S. K.", "initials");
});

await finish();
