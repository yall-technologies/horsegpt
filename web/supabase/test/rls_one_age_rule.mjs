// Database tests for one age rule in the functions that show or find members (20261225139902).
// A teen is known by the age group picked at sign-up or by a birth date. Both must be treated the same.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_one_age_rule.mjs
import { check, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";

const KINDS = {
  "age group only": { age_group: "13_17" },
  "birth date only": { is_18_plus: false, birth_date: birthDate(15) },
};
const NAME = { first_name: "Zelda", last_name: "Sample" };
const FINDERS = ["member_search", "member_search_handles"];

const follow = async (who, whom) => {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [whom]);
};
/** What one reader gets for one person: the shown names, and whether each way of finding people finds them. */
const seen = async (reader, person) => {
  await asOwner();
  const { no } = await one(`select member_no::text no from horsegpt.accounts where user_id = $1`, [person]);
  await as("authenticated", reader);
  const names = await one(`select horsegpt.safe_name($1) safe, horsegpt.display_name_safe($1) short`, [person]);
  const { is_minor: minor } = await one(`select is_minor from horsegpt.member_profile($1)`, [person]);
  const has = async (sql, param) => (await db.query(sql, [param])).rows.some((r) => r.user_id === person);
  const found = [await has(`select user_id from horsegpt.member_by_number($1)`, no)];
  for (const fn of FINDERS) found.push(await has(`select user_id from horsegpt.${fn}($1)`, "zelda sample"));
  return { ...names, minor, found };
};
const all = (found, want) => found.length === 3 && found.every((f) => f === want);

for (const [kind, age] of Object.entries(KINDS)) {
  await check(`a teen known by ${kind}: a stranger gets initials and can't find them, whatever name setting they chose`, async () => {
    await asOwner();
    const teen = await member({ ...NAME, ...age }), stranger = await member();
    for (const setting of ["first_last_initial", "full", "first_only"]) {
      await as("authenticated", teen);
      await db.query(`update horsegpt.accounts set name_display = $2 where user_id = $1`, [teen, setting]);
      const s = await seen(stranger, teen);
      assert(s.safe === "Young rider Z. S." && s.short === "ZS" && s.minor === true && all(s.found, false), `${setting}: ${JSON.stringify(s)}`);
    }
  });
  await check(`a teen known by ${kind}: the teen, and people they are connected with, still see and find the name`, async () => {
    await asOwner();
    const teen = await member({ ...NAME, ...age }), friend = await member();
    await follow(teen, friend);
    assert((await seen(friend, teen)).safe === "Young rider Z. S.", "one follow is not a connection");
    await follow(friend, teen);
    const s = await seen(friend, teen);
    assert(s.safe === "Zelda S." && all(s.found, true), JSON.stringify(s));
    await as("authenticated", teen);
    assert((await one(`select horsegpt.safe_name($1) n`, [teen])).n === "Zelda S.", "own name hidden from the teen");
  });
  await check(`a teen known by ${kind}: a linked parent reads the name on their own page of their teens`, async () => {
    await asOwner();
    const teen = await member({ ...NAME, ...age }), parent = await member();
    await linkParent(parent, teen);
    const s = await seen(parent, teen);
    assert(s.safe === "Young rider Z. S." && all(s.found, false), `the link alone is not a connection: ${JSON.stringify(s)}`);
    const { rows } = await db.query(`select * from horsegpt.guardian_my_teens()`);
    assert(rows.length === 1 && JSON.stringify(rows[0]).includes("Zelda"), JSON.stringify(rows));
  });
}
await check("adults, someone who has turned 18, and members with no age on file are shown and found as before", async () => {
  await asOwner();
  const reader = await member();
  const grown = await member({ ...NAME, ...KINDS["birth date only"] });
  await db.query(`alter table horsegpt.accounts disable trigger user`);
  await db.query(`update horsegpt.accounts set adult_on = current_date where user_id = $1`, [grown]);
  await db.query(`alter table horsegpt.accounts enable trigger user`);
  const people = [await member(NAME), await member({ ...NAME, age_group: "18_plus" }), grown, await member({ ...NAME, is_18_plus: null })];
  for (const [i, person] of people.entries()) {
    const s = await seen(reader, person);
    assert(s.safe === "Zelda S." && s.short === "Zelda Sample" && s.minor === false && all(s.found, true), `${i}: ${JSON.stringify(s)}`);
  }
});
await finish();
