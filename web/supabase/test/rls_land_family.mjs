// The land and ranch apps and families: a linked parent sees what their teen writes there, a stranger never reads a teen's name, and Download my data holds what the apps keep.
import { readdirSync, readFileSync } from "node:fs";
import { finish } from "./harness/rls-harness.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { add, asOwner, assert, check, db, member, one, refused, signedIn } from "./harness/land-helpers.mjs";

const teenIn = async (...adults) => {
  await asOwner(); const p = { teen: await member({ is_18_plus: false, birth_date: birthDate(15) }) };
  for (const a of ["parent", ...adults]) p[a] = await member();
  await linkParent(p.parent, p.teen); return p;
};
const sees = async (parent, teen) => { await signedIn(parent); return (await db.query("select kind, detail from horsegpt.guardian_teen_activity($1)", [teen])).rows; };
const mine = async (who) => { await signedIn(who); return (await one("select horsegpt.my_data_export() as x")).x; };

await check("a linked parent sees what is shared in their teen's circle, a lost pet notice and pet sitting notes; nobody else can ask", async () => {
  const p = await teenIn("owner");
  await signedIn(p.owner); const { id } = await one("select horsegpt.ag_circle_new('Test circle') as id"), { connection_code: code } = await one("select connection_code from horsegpt.open_ag_circles where id = $1", [id]);
  await add("open_ag_circle_items", { circle_id: id, title: "Words from the owner" });
  for (const who of ["parent", "teen"]) { await signedIn(p[who]); await one("select horsegpt.ag_circle_join($1)", [code]); }
  await add("open_ag_circle_items", { circle_id: id, title: "Words from the teen", body: "Meet at the barn" });
  await asOwner(); const { id: pet } = await one("insert into horsegpt.barnpets_animals (owner_id, name, pet_kind, lost_at, lost_place) values ($1, 'Test Dog', 'Dog', now(), 'Test Road') returning id", [p.teen]);
  await db.query("insert into horsegpt.barnpets_sits (owner_id, sitter_id, pet_ids, starts_on, ends_on, house_notes) values ($1, $2, array[$3::uuid], current_date, current_date, 'Key is under the mat')", [p.teen, p.parent, pet]);
  const got = await sees(p.parent, p.teen), has = (kind, words) => got.some((r) => r.kind === kind && r.detail.includes(words));
  assert(has("group_message", "Meet at the barn"), "what the teen shared"); assert(has("group_message_received", "Words from the owner"), "what was shared with them");
  assert(has("post", "Test Dog, Test Road"), "the lost pet"); assert(has("direct_message", "Key is under the mat"), "the pet sitting note");
  await signedIn(p.owner); await refused("select * from horsegpt.guardian_teen_activity($1)", [p.teen], /HG_NOT_PARENT/);
});

await check("in a circle a teen's name shows in full only to people connected to them", async () => {
  const p = await teenIn("owner");
  await signedIn(p.owner); const { id } = await one("select horsegpt.ag_circle_new('Test circle') as id"), { connection_code: code } = await one("select connection_code from horsegpt.open_ag_circles where id = $1", [id]);
  for (const who of ["parent", "teen"]) { await signedIn(p[who]); await one("select horsegpt.ag_circle_join($1)", [code]); }
  const name = async (who) => { await signedIn(p[who]); return (await one("select name from horsegpt.ag_circle_names($1) where user_id = $2", [id, p.teen])).name; };
  assert((await name("owner")).startsWith("Young rider "), "a stranger reads the teen's name"); assert(!(await name("teen")).startsWith("Young rider "), "the teen's own name");
});

await check("Download my data holds every land table, only the member's own rows, and never a gadget's key", async () => {
  await asOwner(); const { prosrc } = await one("select prosrc from pg_proc where oid = 'horsegpt.land_my_data(uuid)'::regprocedure"), dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => f.startsWith("2026122609")).flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/(?:create|alter) table horsegpt\.((?:acrebook|barnpets|hayfield|homestead|land|open_ag|ranchwatch|safehaven)_\w+)/g)].map((m) => m[1]));
  // Kept once for everybody, not for a member.
  const left = [...new Set(tables)].filter((t) => t !== "safehaven_programs" && !new RegExp(`\\b${t}\\b`).test(prosrc)); assert(tables.length > 35 && left.length === 0, `not in the download: ${left.join(", ")}`);
  const [me, other] = [await member(), await member()]; await signedIn(me);
  await add("hayfield_fields", { name: "Test East" }); await asOwner();
  await db.query("insert into horsegpt.ranchwatch_devices (owner_id, kind, name, key_hash) values ($1, 'water_tank', 'Test tank', repeat('a', 64))", [me]);
  const x = await mine(me); assert(x.hayfield_fields.length === 1 && x.hayfield_fields[0].name === "Test East" && x.ranchwatch_devices.length === 1, "my own rows"); assert(!JSON.stringify(x).includes("a".repeat(64)), "the gadget's key is in it"); assert("groups_joined" in x && "horses" in x, "a line it had before is gone");
  const y = await mine(other); assert(y.hayfield_fields.length === 0 && y.ranchwatch_devices.length === 0, "someone else's rows");
  await refused("select horsegpt.land_my_data($1)", [me], /permission denied/);
});

await check("when two copies of a horse are put together its retirement page goes along, and comes back when they are taken apart", async () => {
  await asOwner(); const me = await member(); await signedIn(me);
  const horse = async () => (await one("insert into horsegpt.animals (name) values ('Test Old Red') returning id")).id, [a, b] = [await horse(), await horse()];
  const r = await add("safehaven_retirees", { horse_name: "Test Old Red", animal_id: b }), on = async () => (await one("select animal_id from horsegpt.safehaven_retirees where id = $1", [r.id])).animal_id;
  const { r: merge } = await one("select horsegpt.horse_merge($1, $2) as r", [a, b]); assert(await on() === a, "it stayed on the copy");
  await one("select horsegpt.horse_unmerge($1)", [merge.id]); assert(await on() === b, "it didn't come back");
});

await finish();
