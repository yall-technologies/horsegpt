// HorsePages: my own list, the short addresses members pick, where they lead, and who finds a page by name (20261226155000). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horsepages.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate } from "./harness/profiles_social-helpers.mjs";
import { business, enter, force, once, person, run, same } from "./harness/biz-helpers.mjs";

const rows = async (uid, sql, args = []) => { await enter(uid); return (await db.query(sql, args)).rows; };
const horse = async (owner, name, audience = "members") => { await asOwner(); return (await db.query("insert into horsegpt.animals (owner_id, name, audience) values ($1, $2, $3) returning id", [owner, name, audience])).rows[0].id; };
const slugOf = (n) => `sample-${n}-${Math.random().toString(36).slice(2, 10)}`;
const leads = async (uid, kind, slug) => {
  const [hit] = await rows(uid, "select * from horsegpt.resolve_canonical_slug($1, $2)", [kind, slug]);
  return hit ? (await rows(uid, "select * from horsegpt.horsepage_home($1)", [hit.thing_uuid]))[0] ?? null : null;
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

await check("a child's page keeps its random address, and signed-out visitors get nothing", async () => {
  const teen = await person({ birth_date: birthDate(15) }); await asOwner();
  const { id } = (await db.query("insert into horsegpt.profiles (owner_id, kind, name, slug, is_minor) values ($1, 'rider', 'S. R.', 'rider-' || substr(md5(random()::text), 1, 10), true) returning id", [teen])).rows[0];
  await enter(teen); await mustFail("select horsegpt.horsepage_address('page', $1, 'sample-teen-name')", [id], /HG_NOT_YOURS/);
  same((await rows(teen, "select fixed from horsegpt.my_horsepages() where id = $1", [id]))[0].fixed, true, "fixed");
  await asOwner(); await db.query("set local role anon");
  for (const f of ["my_horsepages()", "horsepages_find('sample')", "horsepage_home(gen_random_uuid())", "horsepage_address('page', gen_random_uuid(), 'sample-x')"]) await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});

await check("the old List a HorsePage door is closed, so no page is made that the list doesn't show", async () => {
  await enter(await person());
  await mustFail("select horsegpt.horsepages_publish('Sample Old Page', 'business', 'Sample Town')", [], /permission denied/);
});

await finish();
