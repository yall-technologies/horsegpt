// Words nobody found anything for are kept without saying who searched, and only staff can read or close them.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const note = async (user, words, place = "search") => { await as("authenticated", user); await db.query(`select horsegpt.empty_search_note($1, $2)`, [place, words]); };
const saved = async (words) => { await asOwner(); return rows(`select * from horsegpt.empty_searches where words = $1`, [words]); };
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };

await check("two members with the same words count as two, one member twice as one", async () => {
  const [a, b] = [await member(), await member()];
  await note(a, "  Sample   DUN Filly ");
  await note(a, "sample dun filly");
  await note(b, "Sample dun filly");
  const r = await saved("sample dun filly");
  assert(r.length === 1 && r[0].members === 2, JSON.stringify(r));
  assert(!JSON.stringify(r).includes(a) && !JSON.stringify(r).includes(b), "never says who");
});

await check("emails, long numbers, one letter and unknown places are never kept", async () => {
  const a = await member();
  for (const w of ["someone@example.com", "555 010 0199", "985000000000001", "x", ""]) await note(a, w);
  await note(a, "sample unknown place", "elsewhere");
  await asOwner();
  assert(Number((await one(`select count(*) n from horsegpt.empty_searches`)).n) === 0, "nothing kept");
});

await check("the daily limit is the Admin setting, and 0 stops the list", async () => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2' where key = 'empty_search_member_max'`);
  const a = await member();
  for (const w of ["limit one", "limit two", "limit three"]) await note(a, w);
  assert((await saved("limit two")).length === 1 && (await saved("limit three")).length === 0, "stops at two");
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'empty_search_member_max'`);
  await note(await member(), "limit zero");
  assert((await saved("limit zero")).length === 0, "off");
  await db.query(`update horsegpt.system_settings set value = '40' where key = 'empty_search_member_max'`);
});

await check("members and visitors can't read or close the list", async () => {
  const a = await member();
  await note(a, "sample dun filly");
  await mustFail(`select * from horsegpt.empty_searches`);
  await mustFail(`select * from horsegpt.admin_empty_searches()`);
  await mustFail(`select horsegpt.admin_empty_search_close('search', 'sample dun filly', 'added', 'try')`);
  await as("anon", null);
  await mustFail(`select horsegpt.empty_search_note('search', 'signed out words')`);
});

await check("staff see the most asked first, close one with a reason, and it opens again when searched again", async () => {
  const boss = await admin();
  await note(await member(), "sample dun filly");
  await note(await member(), "sample dun filly");
  await note(await member(), "sample rare name");
  await as("authenticated", boss);
  const list = await rows(`select * from horsegpt.admin_empty_searches()`);
  assert(list[0].words === "sample dun filly" && Number(list[0].this_week) === 2, JSON.stringify(list.slice(0, 2)));
  await mustFail(`select horsegpt.admin_empty_search_close('search', 'sample dun filly', 'added', ' ')`);
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_empty_search_close('search', 'sample dun filly', 'added', 'Added from the show results')`);
  assert(!(await rows(`select words from horsegpt.admin_empty_searches()`)).some((r) => r.words === "sample dun filly"), "gone from the list");
  await asOwner();
  assert(Number((await one(`select count(*) n from horsegpt.audit_log where action = 'empty_search_close' and actor = $1`, [boss])).n) === 1, "in the audit log");
  await note(boss, "sample dun filly");
  assert((await saved("sample dun filly"))[0].outcome === "added", "staff checking it doesn't open it");
  await note(await member(), "sample dun filly");
  assert((await saved("sample dun filly"))[0].outcome === null, "open again");
});

await finish();
