// HorsePages: my own list, the short addresses members pick, where they lead, and who finds a page by name (20261226155000). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horsepages.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, birthDate } from "./harness/profiles_social-helpers.mjs";
import { business, enter, force, once, person, run, same } from "./harness/biz-helpers.mjs";

const rows = async (uid, sql, args = []) => { await enter(uid); return (await db.query(sql, args)).rows; };
const horse = async (owner, name, audience = "members") => { await asOwner(); return (await db.query("insert into horsegpt.animals (owner_id, name, audience) values ($1, $2, $3) returning id", [owner, name, audience])).rows[0].id; };
const slugOf = (n) => `sample-${n}-${Math.random().toString(36).slice(2, 10)}`;
const leads = async (uid, kind, slug) => (await rows(uid, "select * from horsegpt.horsepage_home($1, $2)", [kind, slug]))[0] ?? null;
const no = async (uid, kind, id, address, why) => { await enter(uid); await mustFail("select horsegpt.horsepage_address($1, $2, $3)", [kind, id, address], why); };
const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]); };
/** Who can read the page itself, and what its short address gives each of them: the two must always agree. */
const agree = async (people, kind, id, slug, ref) => {
  for (const [who, uid, may] of people) {
    const table = kind === "page" ? "profiles" : "animals", reads = (await rows(uid, `select id from horsegpt.${table} where id = $1`, [id])).length === 1;
    same([reads, await leads(uid, kind, slug)], [may, may ? { kind, ref } : null], who);
  }
};

await check("only the person who runs a page or owns a horse picks its address, tidied up", async () => {
  const [{ id, owner }, other] = [await business(), await person()], mare = await horse(owner, "Sample Mare"), s = slugOf("a");
  await enter(other);
  await mustFail("select horsegpt.horsepage_address('page', $1, 'sample-mine')", [id], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.horsepage_address('horse', $1, 'sample-mine')", [mare], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.horsepage_address('page', $1, 'sample-mine')", [mare], /HG_NOT_YOURS/);
  same(await once(owner, "horsepage_address", "page", id, `  ${s.toUpperCase().replaceAll("-", " & ")}!`), s, "tidied");
  await enter(owner);
  for (const bad of ["ab", "Admin", "!!!", "x".repeat(61)]) await mustFail("select horsegpt.horsepage_address('page', $1, $2)", [id, bad], /HG_BAD_ADDRESS/);
  await force(id, "claim_status", "unclaimed");
  await enter(owner); await mustFail("select horsegpt.horsepage_address('page', $1, 'sample-late')", [id], /HG_NOT_YOURS/);
});

await check("an address belongs to one page; the old one still opens it and can be taken back", async () => {
  const [a, b, visitor] = [await business(), await business(), await person()], [one, two] = [slugOf("one"), slugOf("two")];
  await run(a.owner, "horsepage_address", "page", a.id, one);
  await run(a.owner, "horsepage_address", "page", a.id, two);
  await enter(b.owner);
  for (const s of [one, two]) await mustFail("select horsegpt.horsepage_address('page', $1, $2)", [b.id, s], /HG_ADDRESS_TAKEN/);
  const [{ slug }] = await rows(b.owner, "select slug from horsegpt.profiles where id = $1", [b.id]);
  await enter(a.owner); await mustFail("select horsegpt.horsepage_address('page', $1, $2)", [a.id, slug], /HG_ADDRESS_TAKEN/);
  const home = (await rows(a.owner, "select slug from horsegpt.profiles where id = $1", [a.id]))[0].slug;
  for (const s of [one, two]) same(await leads(visitor, "page", s), { kind: "page", ref: home }, s);
  await run(a.owner, "horsepage_address", "page", a.id, one);
  const [mine] = await rows(a.owner, "select address, old from horsegpt.my_horsepages() where id = $1", [a.id]);
  same([mine.address, mine.old], [one, [two]], "back to the first");
});

await check("the day's limit and the most one page holds both count, and an old address is free", async () => {
  const { id, owner } = await business(), [one, two] = [slugOf("l1"), slugOf("l2")];
  await asOwner(); await db.query("update horsegpt.system_settings set value = '2' where key = 'page_addresses_per_day'");
  await run(owner, "horsepage_address", "page", id, one); await run(owner, "horsepage_address", "page", id, two);
  await enter(owner); await mustFail("select horsegpt.horsepage_address('page', $1, $2)", [id, slugOf("l3")], /HG_ADDRESS_LIMIT/);
  same(await once(owner, "horsepage_address", "page", id, one), one, "an old one again");
  await asOwner(); await db.query("update horsegpt.system_settings set value = case key when 'page_addresses_kept' then '2'::jsonb else '50'::jsonb end where key in ('page_addresses_per_day', 'page_addresses_kept')");
  await enter(owner); await mustFail("select horsegpt.horsepage_address('page', $1, $2)", [id, slugOf("l4")], /HG_ADDRESS_FULL/);
});

await check("a horse only its owner sees is not given away by its address or found by name", async () => {
  const [owner, visitor] = [await person(), await person()], tag = slugOf("quiet"), name = `Sample ${tag}`;
  const [hid, open] = [await horse(owner, `${name} hidden`, "owner"), await horse(owner, `${name} open`)];
  await run(owner, "horsepage_address", "horse", hid, `${tag}-h`); await run(owner, "horsepage_address", "horse", open, `${tag}-o`);
  same([await leads(visitor, "horse", `${tag}-h`), await leads(visitor, "horse", `${tag}-o`)], [null, { kind: "horse", ref: open }], "leads");
  same(await leads(owner, "horse", `${tag}-h`), { kind: "horse", ref: hid }, "owner");
  const found = async (uid) => (await rows(uid, "select id from horsegpt.horsepages_find($1)", [name])).map((r) => r.id).sort();
  same([await found(visitor), await found(owner)], [[open], [hid, open].sort()], "found");
  same((await rows(owner, "select id from horsegpt.horsepages_find('%%')")).length, 0, "signs alone find nothing");
  same((await rows(visitor, "select id from horsegpt.my_horsepages()")).length, 0, "somebody else's list");
});

await check("a team page's short address opens for its admin and staff, and for nobody else", async () => {
  const { id, owner } = await business(), [boss, staff, stranger] = [await person(), await person(), await person()], s = slugOf("team");
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active'), ($1, $3, 'staff', 'active')", [id, boss, staff]);
  await force(id, "audience", "team");
  await run(boss, "horsepage_address", "page", id, s);
  const ref = (await rows(owner, "select slug from horsegpt.profiles where id = $1", [id]))[0].slug;
  await agree([["owner", owner, true], ["team admin", boss, true], ["staff", staff, true], ["stranger", stranger, false]], "page", id, s, ref);
  await no(staff, "page", id, slugOf("staff"), /HG_NOT_YOURS/);
});

await check("a private horse's short address opens for the vet it is shared with, and gives a stranger nothing", async () => {
  const [owner, vet, stranger] = [await person(), await person(), await person()];
  for (const audience of ["owner", "team"]) {
    const h = await horse(owner, "Sample Shared", audience), s = slugOf("vet");
    await run(owner, "horsepage_address", "horse", h, s);
    await asOwner(); await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'vet')", [h, vet]);
    await agree([["owner", owner, true], ["vet", vet, true], ["stranger", stranger, false]], "horse", h, s, h);
  }
  const later = await horse(owner, "Sample Later"), s = slugOf("later");
  await run(owner, "horsepage_address", "horse", later, s);
  await enter(owner); await db.query("update horsegpt.animals set audience = 'owner' where id = $1", [later]);
  await agree([["owner", owner, true], ["stranger", stranger, false]], "horse", later, s, later);
});

await check("nobody under 18 picks an address, for a horse, a farm or a business, and nobody picks one on theirs", async () => {
  const teen = await person({ is_18_plus: false, birth_date: birthDate(15) }), helper = await person(); await asOwner();
  same((await db.query("select horsegpt.is_minor_account($1) as m", [teen])).rows[0].m, true, "a real teen account");
  const made = [["horse", await horse(teen, "Sample Teen Horse")]];
  for (const kind of ["farm", "business"]) {
    await enter(teen);
    made.push(["page", (await db.query("insert into horsegpt.profiles (kind, slug, name) values ($1, $2, 'Jane Sample Farm') returning id", [kind, slugOf(kind)])).rows[0].id]);
  }
  for (const [kind, id] of made) {
    await no(teen, kind, id, slugOf("jane-sample"), /HG_NOT_YOURS/);
    same((await rows(teen, "select fixed, address from horsegpt.my_horsepages() where id = $1", [id]))[0], { fixed: true, address: null }, `${kind} box is hidden`);
  }
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [made[1][1], helper]);
  await no(helper, "page", made[1][1], slugOf("jane-sample"), /HG_NOT_YOURS/);
  const grown = await business(); await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [grown.id, teen]);
  await no(teen, "page", grown.id, slugOf("jane-sample"), /HG_NOT_YOURS/);
});

await check("a page still waiting for its claim offers no box, and signed-out visitors get nothing", async () => {
  const { id, owner } = await business();
  same((await rows(owner, "select fixed from horsegpt.my_horsepages() where id = $1", [id]))[0].fixed, false, "claimed");
  await force(id, "claim_status", "pending");
  same((await rows(owner, "select fixed from horsegpt.my_horsepages() where id = $1", [id]))[0].fixed, true, "waiting");
  await asOwner(); await db.query("set local role anon");
  for (const f of ["my_horsepages()", "horsepages_find('sample')", "horsepage_home('page', 'sample')", "horsepage_address('page', gen_random_uuid(), 'sample-x')", "admin_page_address_remove('page', 'sample', 'sample reason here')"]) await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});

await check("accents come off, and rude words or names that pass as HorseGPT are refused from the Admin list", async () => {
  const { id, owner } = await business(), visitor = await person(), t = slugOf("x").slice(7);
  await setting("page_addresses_per_day", 50);
  same(await once(owner, "horsepage_address", "page", id, `Rancho Peña ${t}`), `rancho-pena-${t}`, "tidied");
  same((await leads(visitor, "page", `rancho-peña-${t}`))?.kind, "page", "typed with the accent");
  for (const bad of ["horsegpt-support", "horse-gpt-team", "h0rsegpt", "yalls-cash", "customer-support", "Fuck You", "f-u-c-k", "sh1t-farm", "mierda", "Maricón"]) await no(owner, "page", id, bad, /HG_ADDRESS_WORDS/);
  for (const fine of ["scunthorpe", "equine-support", "vergara", "administration-hall"]) same(await once(owner, "horsepage_address", "page", id, `${fine}-${t}`), `${fine}-${t}`, "allowed");
  await setting("page_address_words", "*, , samplebad");
  await no(owner, "page", id, `samplebad-${t}`, /HG_ADDRESS_WORDS/);
  same(await once(owner, "horsepage_address", "page", id, `fine-${t}`), `fine-${t}`, "an empty word in the list refuses nothing");
});

await check("the day's limit counts against the person picking, not the page's owner", async () => {
  const { id, owner } = await business(), boss = await person(), mare = await horse(owner, "Sample Own");
  await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [id, boss]);
  await setting("page_addresses_per_day", 2);
  for (const n of ["b1", "b2"]) await run(boss, "horsepage_address", "page", id, slugOf(n));
  await no(boss, "page", id, slugOf("b3"), /HG_ADDRESS_LIMIT/);
  const s = slugOf("own"); same(await once(owner, "horsepage_address", "horse", mare, s), s, "the owner still has theirs");
});

await check("when two copies of a horse are put together, both addresses lead to the kept one, and come apart again", async () => {
  const [owner, visitor] = [await person(), await person()], [keep, copy] = [await horse(owner, "Sample Keep"), await horse(owner, "Sample Copy")], [s, next] = [slugOf("copy"), slugOf("kept")];
  await run(owner, "horsepage_address", "horse", copy, s);
  const merge = await once(owner, "horse_merge", keep, copy);
  await agree([["owner", owner, true], ["visitor", visitor, true]], "horse", keep, s, keep);
  const mine = async (id) => { const [m] = await rows(owner, "select address, old from horsegpt.my_horsepages() where id = $1", [id]); return m && [m.address, m.old]; };
  same(await mine(keep), [s, []], "the kept horse shows it");
  await no(owner, "horse", copy, slugOf("gone"), /HG_NOT_YOURS/);
  await run(owner, "horsepage_address", "horse", keep, next);
  same(await mine(keep), [next, [s]], "a new one on the kept horse");
  await asOwner(); const id = (await db.query("select id from horsegpt.horse_merges where copy_id = $1 and undone_at is null", [copy])).rows[0].id;
  await run(owner, "horse_unmerge", id);
  same([(await leads(visitor, "horse", s))?.ref, (await leads(visitor, "horse", next))?.ref], [copy, keep], `apart again (${JSON.stringify(merge)})`);
  same(await once(owner, "horsepage_address", "horse", copy, s), s, "the copy takes its own back");
});

await check("a deleted page's address goes back only to the person who picked it", async () => {
  const [a, b] = [await business(), await business()], s = slugOf("gone");
  await run(a.owner, "horsepage_address", "page", a.id, s);
  await asOwner(); await db.query("delete from horsegpt.profiles where id = $1", [a.id]);
  same(await leads(b.owner, "page", s), null, "opens nothing");
  await no(b.owner, "page", b.id, s, /HG_ADDRESS_TAKEN/);
  const again = await horse(a.owner, "Sample Other");
  same(await once(a.owner, "horsepage_address", "horse", again, s), s, "a horse has its own list of addresses");
  await enter(a.owner); const id = (await db.query("insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Again') returning id", [slugOf("again")])).rows[0].id;
  same(await once(a.owner, "horsepage_address", "page", id, s), s, "picked again");
  same((await leads(b.owner, "page", s))?.kind, "page", "opens the new page");
});

await check("staff take an address away with a reason; it opens nothing and nobody picks it again", async () => {
  const { id, owner } = await business(), boss = await admin(), s = slugOf("away"), take = "select horsegpt.admin_page_address_remove('page', $1, $2)";
  await run(owner, "horsepage_address", "page", id, s);
  await enter(owner); await mustFail(take, [s, "a long enough reason"], /Only an admin/);
  await enter(boss); await mustFail(take, [s, "x"], /HG_REASON/); await mustFail(take, [slugOf("none"), "a long enough reason"], /HG_NOT_FOUND/);
  await run(boss, "admin_page_address_remove", "page", s, "a long enough reason");
  same([await leads(owner, "page", s), (await rows(owner, "select address from horsegpt.my_horsepages() where id = $1", [id]))[0].address], [null, null], "gone");
  await no(owner, "page", id, s, /HG_ADDRESS_TAKEN/);
  await asOwner(); await db.query("delete from horsegpt.profiles where id = $1", [id]);
  await no(owner, "horse", await horse(owner, "Sample"), "ab", /HG_BAD_ADDRESS/);
  same((await rows(boss, "select reason from horsegpt.audit_log where action = 'page_address.remove' and target_id = $1", [s])).length, 1, "written in the audit log");
});

await check("nobody writes in the address book by hand", async () => {
  const { id, owner } = await business(); await enter(owner);
  await mustFail("insert into core.slug_history (thing_uuid, namespace, slug) select thing_uuid, 'page', 'sample-by-hand' from ident.things where home_key = $1", [id], /permission denied/);
  await mustFail("update core.slug_history set is_current = true", [], /permission denied/);
});

await check("the old List a HorsePage door is closed, so no page is made that the list doesn't show", async () => {
  await enter(await person());
  await mustFail("select horsegpt.horsepages_publish('Sample Old Page', 'business', 'Sample Town')", [], /permission denied/);
});

await finish();
