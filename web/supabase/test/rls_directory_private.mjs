// What a business page keeps private, and what nobody can get round: places, hidden reviews, visits, photos, limits, children and closed accounts
// (20261226180000 to 180800). Made-up people and businesses only.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_directory_private.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, birthDate } from "./harness/profiles_social-helpers.mjs";
import { business, enter, force, once, person, run, same, val } from "./harness/biz-helpers.mjs";

const KIND = "farrier";
const child = () => person({ is_18_plus: false, birth_date: birthDate(15), first_name: "Sample", last_name: "Kid" });
const limit = async (key, n) => { await asOwner(); await db.query("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, n]); };
/** A client on the business's own list, tied to a member, under the name the business gave them. */
async function client(page, user, name) {
  await asOwner();
  return val("insert into horsegpt.biz_clients (profile_id, user_id, name) values ($1, $2, $3) returning id", [page, user, name]);
}
const visit = (b, who, more = {}) => once(b.owner, "biz_workbook_save", b.id, { client: who, kind: KIND, horse_name: "Sample Horse", answers: { note: "quiet" }, ...more });
/** A stored file, and whether this member may open it. */
async function file(name, bucket = "records") { await asOwner(); await db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]); return name; }
const opens = async (uid, name) => { await enter(uid); return Number(await val("select count(*) from storage.objects where name = $1", [name])) === 1; };
async function parentOf(kid) {
  const parent = await person({ first_name: "Sample", last_name: "Parent" });
  await asOwner();
  const link = async (uid) => {
    await db.query("insert into horsegpt_lockbox.links (user_id) values ($1) on conflict do nothing", [uid]);
    return val("select link_id from horsegpt_lockbox.links where user_id = $1", [uid]);
  };
  await db.query("insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at) values ($1, $2, now())", [await link(parent), await link(kid)]);
  return parent;
}
async function offer(b, more = {}) {
  await asOwner();
  const times = JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, start: "09:00", end: "17:00" })));
  const id = await val("insert into horsegpt.booking_offers (owner_id, profile_id, kind, title, minutes, open_times, tz) values ($1, $2, 'lesson', 'Sample lesson', 60, $3, 'America/Denver') returning id", [b.owner, b.id, times]);
  await run(b.owner, "booking_rules_set", id, { page: b.id, yes_at_once: true, ...more });
  return id;
}
async function book(uid, id, more = {}) {
  await enter(uid);
  const at = await val("select starts_at from horsegpt.booking_open_slots($1, current_date + 2, 3) limit 1", [id]);
  return once(uid, "biz_book", id, at, more);
}

await check("another place keeps the page's own rules: no address for a mobile pro, no phone the business keeps off", async () => {
  const [b, visitor] = [await business(KIND, { comes_to_you: true, hidden_facts: ["phone"] }), await person()];
  await run(b.owner, "biz_put", b.id, "place", { label: "Home shop", address: "1 Sample Rd", phone: "555-010-0100", city: "Sampleton" });
  const seen = async (uid) => { const [p] = (await once(uid, "biz_page", b.id)).places; return [p.label, p.city, p.address, p.phone]; };
  same(await seen(visitor), ["Home shop", "Sampleton", null, null], "visitor");
  same(await seen(b.owner), ["Home shop", "Sampleton", "1 Sample Rd", "555-010-0100"], "the business");
  await run(b.owner, "biz_save", b.id, { comes_to_you: false, hidden_facts: ["address"] });
  same(await seen(visitor), ["Home shop", "Sampleton", null, "555-010-0100"], "address kept off");
});

await check("a review staff hid, or are looking at, can't be washed off by taking it down and posting again", async () => {
  const [b, me, other, staff] = [await business(), await person(), await person(), await admin()];
  const seen = async (uid) => (await run(uid, "biz_reviews_of", b.id, 0)).length;
  const post = () => once(me, "biz_review_save", b.id, { stars: 1, body: "Sample rude words" });
  const first = await post();
  await run(other, "biz_review_flag", first, "rude", null);
  await run(me, "biz_review_drop", b.id);
  same([await seen(me), await seen(other), (await once(other, "biz_page", b.id)).rating.reviews], [0, 0, 0], "gone from every screen");
  const flag = (await once(staff, "admin_biz_waiting")).flags[0];
  same(flag.body, "Sample rude words", "staff still see what was reported");
  same(await post(), first, "the same review");
  await run(staff, "admin_biz_decide", "flag", flag.id, true, "Rude words");
  await run(me, "biz_review_drop", b.id);
  await asOwner(); same((await db.query("select body, hidden_at is not null as hidden from horsegpt.biz_reviews where id = $1", [first])).rows, [{ body: null, hidden: true }], "words gone, mark kept");
  await post();
  same([await seen(other), (await run(me, "biz_reviews_of", b.id, 0))[0].hidden], [0, true], "still hidden");
});

await check("a review nobody reported is really deleted, and so is a dropped one staff find nothing wrong with", async () => {
  const [b, me, other, staff] = [await business(), await person(), await person(), await admin()];
  const rows = async () => { await asOwner(); return Number(await val("select count(*) from horsegpt.biz_reviews where profile_id = $1", [b.id])); };
  await once(me, "biz_review_save", b.id, { stars: 4 }); await run(me, "biz_review_drop", b.id);
  same(await rows(), 0, "plain");
  const r = await once(me, "biz_review_save", b.id, { stars: 4, body: "Sample" });
  await run(other, "biz_review_flag", r, "other", null); await run(me, "biz_review_drop", b.id);
  same(await rows(), 1, "waits for staff");
  await run(staff, "admin_biz_decide", "flag", (await once(staff, "admin_biz_waiting")).flags[0].id, false, "Nothing wrong");
  same(await rows(), 0, "then goes");
});

await check("a visit stays with the client it was written for, and the client never sees what the business calls them", async () => {
  const [b, ann, bob] = [await business(), await person(), await person()];
  const [a, o] = [await client(b.id, ann, "Sample slow payer"), await client(b.id, bob, "Bob")];
  const mine = await visit(b, o);
  await enter(b.owner); await mustFail("select horsegpt.biz_workbook_save($1, $2)", [b.id, JSON.stringify({ id: mine, client: a, kind: KIND, horse_name: "Other Horse", share: true })], /HG_NOT_FOUND/);
  same([(await run(bob, "biz_workbooks_of", null, null)).length, (await run(ann, "biz_workbooks_of", null, null)).length], [0, 0], "nothing shared");
  await visit(b, a, { share: true });
  const [got] = await run(ann, "biz_workbooks_of", null, null);
  same([got.horse_name, "client" in got, "client_id" in got], ["Sample Horse", false, false], "no private name");
  same(JSON.stringify(await once(ann, "my_directory_data")).includes("slow payer"), false, "nor in the download");
  same((await run(b.owner, "biz_workbooks_of", b.id, a))[0].client, "Sample slow payer", "the business does");
});

await check("photos of a visit or a request open only for the people in it", async () => {
  const [b, me, stranger, rival] = [await business(), await person(), await person(), await business()];
  const c = await client(b.id, me, "Sample");
  const [ofVisit, ofAsk] = [await file(`${b.owner}/directory/visit.jpg`), await file(`${me}/directory/ask.jpg`)];
  const id = await visit(b, c, { photos: [ofVisit] });
  same([await opens(b.owner, ofVisit), await opens(me, ofVisit), await opens(stranger, ofVisit)], [true, false, false], "before sharing");
  await visit(b, c, { id, photos: [ofVisit], share: true });
  same([await opens(me, ofVisit), await opens(stranger, ofVisit), await opens(rival.owner, ofVisit)], [true, false, false], "shared");
  await once(me, "biz_ask_send", { what: "Reset two horses", city: "Sampleton", state: "TX", pages: [b.id], photos: [ofAsk] });
  same([await opens(b.owner, ofAsk), await opens(me, ofAsk), await opens(stranger, ofAsk), await opens(rival.owner, ofAsk)], [true, true, false, false], "a request");
});

const block = async (from, to) => { await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [from, to]); };
const opened = async (name, ...people) => { const out = []; for (const uid of people) out.push(await opens(uid, name)); return out; };
/** A business page with one photo on it, added by the owner unless somebody else is named. */
async function pagePhoto(by) {
  const b = await business(), who = by ?? b.owner;
  if (by) { await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [b.id, by]); }
  const photo = await file(`${who}/directory/${randomUUID()}.jpg`, "photos");
  return { b, photo, id: await once(who, "biz_put", b.id, "photo", { path: photo }) };
}
/** A review with one photo on it. */
async function reviewPhoto() {
  const [b, me] = [await business(), await person()];
  const photo = await file(`${me}/directory/${randomUUID()}.jpg`, "photos");
  return { b, me, photo, id: await once(me, "biz_review_save", b.id, { stars: 4, body: "Sample", photos: [photo] }) };
}

await check("another member opens a photo on a business page, until it comes off", async () => {
  const [visitor, { b, photo, id }] = [await person(), await pagePhoto()];
  same([await opened(photo, visitor, b.owner), (await once(visitor, "biz_page", b.id)).photos.length], [[true, true], 1], "on the page");
  await run(b.owner, "biz_drop", b.id, "photo", id);
  same(await opened(photo, visitor), [false], "taken off");
});

await check("a business page a member can't see keeps its photos shut", async () => {
  const [visitor, blocked, blocker, mate, { b, photo }] = [await person(), await person(), await person(), await person(), await pagePhoto()];
  await block(b.owner, blocked); await block(blocker, b.owner);
  same(await opened(photo, visitor, blocked, blocker), [true, false, false], "a block, either way");
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'staff', 'active')", [b.id, mate]);
  for (const [who, want] of [["team", [false, true, true]], ["private", [false, false, true]], ["members", [true, true, true]]]) {
    await force(b.id, "visibility", who);
    same(await opened(photo, visitor, mate, b.owner), want, `shown to ${who}`);
  }
  await asOwner(); await db.query("select set_config('horsegpt.allow_hide', 'on', true)");
  await db.query("update horsegpt.profiles set hidden_at = now() where id = $1", [b.id]);
  same(await opened(photo, visitor, mate, b.owner), [false, false, true], "hidden by staff");
});

await check("a closed business account shuts its photos", async () => {
  const [visitor, { b, photo }] = [await person(), await pagePhoto()];
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.accounts set status = 'closed' where user_id = $1", [b.owner]);
  await db.query("set local session_replication_role = origin");
  same(await opened(photo, visitor), [false], "closed");
});

await check("a photo a helper put on the page: not for someone the helper blocked, and the page leaves it out for them", async () => {
  const [helper, visitor, blocked] = [await person(), await person(), await person()];
  const { b, photo } = await pagePhoto(helper);
  await block(helper, blocked);
  same(await opened(photo, b.owner, helper, visitor, blocked), [true, true, true, false], "who opens it");
  const listed = async (uid) => (await once(uid, "biz_page", b.id)).photos.length;
  same([await listed(b.owner), await listed(visitor), await listed(blocked)], [1, 1, 0], "who has it on the page");
  const card = async (uid) => { await enter(uid); return val("select photo from horsegpt.biz_cards('{}', array[$1]::uuid[])", [b.id]); };
  same([await card(visitor), await card(blocked)], [photo, null], "in the results");
});

await check("another member and the business open a photo on a review, a blocked member doesn't", async () => {
  const [visitor, blocked, blocker, { b, me, photo }] = [await person(), await person(), await person(), await reviewPhoto()];
  await block(me, blocked); await block(blocker, me);
  same(await opened(photo, me, visitor, b.owner, blocked, blocker), [true, true, true, false, false], "who opens it");
  await force(b.id, "visibility", "private");
  same(await opened(photo, me, visitor, b.owner), [true, false, true], "a private page");
});

await check("a review staff hid keeps its photo shut for everybody but the member who wrote it", async () => {
  const [visitor, staff, { b, me, photo, id }] = [await person(), await admin(), await reviewPhoto()];
  await run(visitor, "biz_review_flag", id, "private", null);
  await run(staff, "admin_biz_decide", "flag", (await once(staff, "admin_biz_waiting")).flags[0].id, true, "Sample reason");
  same(await opened(photo, visitor, b.owner, me), [false, false, true], "hidden");
});

await check("a review taken down shuts its photo at once, also while staff still look at it", async () => {
  const visitor = await person();
  for (const reported of [false, true]) {
    const { b, me, photo, id } = await reviewPhoto();
    if (reported) await run(visitor, "biz_review_flag", id, "other", null);
    same(await opened(photo, visitor), [true], "before");
    await run(me, "biz_review_drop", b.id);
    same(await opened(photo, visitor, b.owner), [false, false], reported ? "reported" : "plain");
  }
});

await check("reviews switched off, or a closed account, shuts a review's photo", async () => {
  const [visitor, one, two] = [await person(), await reviewPhoto(), await reviewPhoto()];
  await asOwner(); await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.accounts set status = 'closed' where user_id = $1", [one.me]);
  await db.query("set local session_replication_role = origin");
  same([await opened(one.photo, visitor), await opened(two.photo, visitor)], [[false], [true]], "a closed account");
  await asOwner(); await db.query("update horsegpt.feature_flags set enabled = false where key = 'directory_reviews'");
  same(await opened(two.photo, visitor), [false], "switched off");
});

await check("nothing else in the store opens: a photo on nothing, one beside a shown one, a visit's or a request's", async () => {
  const [visitor, { b, photo }] = [await person(), await pagePhoto()];
  const loose = await file(`${b.owner}/directory/${randomUUID()}.jpg`, "photos"), near = await file(`${photo}.jpg`, "photos");
  const ofVisit = await file(`${b.owner}/directory/${randomUUID()}.jpg`, "photos"), ofAsk = await file(`${visitor}/directory/${randomUUID()}.jpg`, "photos");
  await visit(b, await client(b.id, visitor, "Sample"), { photos: [ofVisit], share: true });
  await once(visitor, "biz_ask_send", { what: "Reset two horses", city: "Sampleton", state: "TX", pages: [b.id], photos: [ofAsk] });
  same([await opened(loose, visitor), await opened(near, visitor), await opened(ofVisit, visitor), await opened(ofAsk, b.owner)], [[false], [false], [false], [false]], "shut");
  await enter(visitor); const names = (await db.query("select name from storage.objects where bucket_id = 'photos' and name like $1", [`${b.owner}/%`])).rows;
  same(names, [{ name: photo }], "listing the folder");
  const other = await business();
  await enter(other.owner); await mustFail("select horsegpt.biz_put($1, 'photo', $2)", [other.id, JSON.stringify({ path: loose })], /HG_NOT_YOURS/);
  await enter(visitor); await mustFail("select horsegpt.biz_review_save($1, $2)", [b.id, JSON.stringify({ stars: 4, photos: [loose] })], /HG_NOT_YOURS/);
});

await check("a photo's address has to be a plain one, on a page, a visit and a request", async () => {
  const b = await business(KIND), me = await person(), c = await client(b.id, me, "Sample Client");
  const bad = (who) => `${who}/../${b.owner}/x.jpg`, web = (who) => `${who}/%2e%2e/x.jpg`;
  for (const make of [bad, web]) {
    await enter(b.owner); await mustFail("select horsegpt.biz_put($1, 'photo', $2)", [b.id, JSON.stringify({ path: make(b.owner) })], /check constraint/);
    await mustFail("select horsegpt.biz_workbook_save($1, $2)", [b.id, JSON.stringify({ client: c, kind: KIND, horse_name: "Sample Horse", answers: {}, photos: [make(b.owner)] })], /check constraint/);
    await enter(me); await mustFail("select horsegpt.biz_ask_send($1)", [JSON.stringify({ what: "Reset two horses", city: "Sampleton", state: "TX", pages: [b.id], photos: [make(me)] })], /check constraint/);
  }
});
await check("a request open to every pro nearby shows its photos to those pros only", async () => {
  const [near, vet, me] = [await business(), await business("vet"), await person()];
  const photo = await file(`${me}/directory/open.jpg`);
  await once(me, "biz_ask_send", { what: "Reset two horses", city: "Sampleton", state: "UT", fits: KIND, open_to_all: true, photos: [photo] });
  same([await opens(near.owner, photo), await opens(vet.owner, photo)], [true, false], "who opens it");
});

await check("My data holds the business's own side for its owner and nobody else", async () => {
  const [b, me] = [await business(KIND, { phone: "555-010-0100" }), await person()];
  await visit(b, await client(b.id, me, "Sample Client"));
  await run(b.owner, "biz_put", b.id, "place", { label: "Barn two" });
  const soon = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10);
  await run(b.owner, "biz_day_off_set", soon, soon, null);
  const all = await once(b.owner, "my_directory_data"), [own] = all.my_businesses;
  same(all.days_off.length, 1, "days off");
  same([own.page.phone, own.clients[0].name, own.visits.length, own.places[0].label], ["555-010-0100", "Sample Client", 1, "Barn two"], "owner");
  same("user_id" in own.clients[0], false, "no member's private id");
  same((await once(me, "my_directory_data")).my_businesses, [], "client");
});

await check("a made-up number doesn't get past a limit, and visits have one", async () => {
  const b = await business();
  await limit("business_places_max", 1); await limit("business_visits_per_day", 1);
  await run(b.owner, "biz_put", b.id, "place", { label: "One" });
  await mustFail("select horsegpt.biz_put($1, 'place', '{\"label\":\"Two\"}')", [b.id], /HG_LIMIT/);
  await mustFail("select horsegpt.biz_put($1, 'place', $2)", [b.id, JSON.stringify({ id: randomUUID(), label: "Two" })], /HG_NOT_FOUND/);
  await mustFail("select horsegpt.biz_client_save($1, $2)", [b.id, JSON.stringify({ id: randomUUID(), name: "Two" })], /HG_NOT_FOUND/);
  const c = await once(b.owner, "biz_client_save", b.id, { name: "Sample" });
  await visit(b, c);
  await mustFail("select horsegpt.biz_workbook_save($1, $2)", [b.id, JSON.stringify({ client: c, kind: KIND, horse_name: "Two" })], /HG_DAY_LIMIT/);
});

await check("closing one account leaves the other side's records", async () => {
  const [b, helper, me] = [await business(), await person(), await person()];
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [b.id, helper]);
  await db.query("insert into horsegpt.biz_jobs (profile_id, client_id, what) values ($1, $2, 'Sample job')", [b.id, me]);
  await once(helper, "biz_workbook_save", b.id, { client: await once(helper, "biz_client_save", b.id, { name: "Sample" }), kind: KIND, horse_name: "Sample Horse" });
  await run(helper, "biz_put", b.id, "photo", { path: `${helper}/a.jpg` });
  await asOwner(); await db.query("delete from auth.users where id = any ($1)", [[helper, me]]);
  same([(await run(b.owner, "biz_workbooks_of", b.id, null)).length, (await once(b.owner, "biz_page", b.id)).photos.length, (await run(b.owner, "biz_jobs_of", b.id, null)).map((j) => j.who)], [1, 1, ["A member"]], "kept");
});

await check("distance is whole miles, and a mobile pro is only placed to the nearest town", async () => {
  const [b, me] = [await business(), await person()];
  const put = async (lat) => { await asOwner(); await db.query("update horsegpt.profiles set lat = $2 where id = $1", [b.id, lat]); };
  const miles = async () => { await enter(me); return Number(await val("select miles from horsegpt.biz_find('{\"lat\":40.0,\"lng\":-111.3,\"miles\":200}') where id = $1", [b.id])); };
  await put(40.31); const open = await miles();
  same(Number.isInteger(open), true, "whole miles");
  await run(b.owner, "biz_save", b.id, { comes_to_you: true });
  await put(40.26); const one = await miles(); await put(40.34); same(await miles(), one, "the same anywhere in that area");
});

await check("a parent is told what their child booked and sees it; the pro gets no way to look the child up", async () => {
  const [b, kid, stranger] = [await business(), await child(), await person()];
  const parent = await parentOf(kid);
  const id = await offer(b, { needs_address: true });
  await book(kid, id, { address: "2 Sample Ln" });
  await asOwner();
  const told = (await db.query("select title, body from horsegpt.notifications where user_id = $1 and kind = 'child_booking'", [parent])).rows;
  same([told.length, told[0].title.includes("Sample lesson"), told[0].body.includes("2 Sample Ln")], [1, true, true], "told");
  same((await run(parent, "child_bookings")).length, 1, "on the parent's screen");
  same([(await run(stranger, "child_bookings")).length, (await run(kid, "child_bookings")).length], [0, 0], "nobody else's");
  same((await run(b.owner, "biz_clients_of", b.id, null)).map((c) => c.handle), [null], "no link to a child");
});

await check("a child's question leaves the town out for everybody else, and a child picks no address for a horse", async () => {
  const [kid, other, grown] = [await child(), await person(), await person()];
  for (const uid of [kid, grown]) await once(uid, "biz_want_save", { what: "Who trims near me", city: "Sampleton", state: "UT" });
  same((await run(other, "biz_wants_list", null, null)).map((w) => w.city).sort(), ["Sampleton", null], "others");
  same((await run(kid, "biz_wants_list", null, null)).find((w) => w.mine).city, "Sampleton", "their own");
  await enter(kid); const horse = await val("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Pony') returning id", [kid]);
  await mustFail("select horsegpt.horsepage_address('horse', $1, 'sample-pony')", [horse], /HG_NOT_YOURS/);
  await enter(kid); same((await db.query("select fixed from horsegpt.my_horsepages()")).rows, [{ fixed: true }], "no box for it either");
});

await check("a pro who was there can say so, and the pack visit is taken again", async () => {
  const [b, me] = [await business(), await person()];
  const id = await offer(b), c = await client(b.id, me, "Sample");
  await run(b.owner, "biz_pass_give", id, c, 5, null, null);
  const booking = await book(me, id);
  await asOwner(); await db.query("update horsegpt.offer_bookings set starts_at = starts_at - interval '9 days', ends_at = ends_at - interval '9 days' where id = $1", [booking]);
  const left = async () => (await once(me, "booking_rules", id)).pass_left;
  await run(me, "booking_outcome", booking, "pro_no_show"); same(await left(), 5, "given back");
  await run(b.owner, "booking_outcome", booking, "done"); same(await left(), 4, "taken again");
  same((await run(me, "booking_extras")).length, 1, "still listed");
  await asOwner(); same(await val("select outcome from horsegpt.offer_bookings where id = $1", [booking]), "disputed", "both answers");
  await enter(b.owner); await mustFail("select horsegpt.booking_outcome($1, 'done')", [booking], /HG_CLOSED/);
});

await finish();
