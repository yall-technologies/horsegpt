// Guides: members read the published ones and find them by search; only admins change them, and every change is logged.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const SAVE = `select horsegpt.admin_save_guide($1, $2, $3, $4, 'barn_managers', '/barn', 10, $5, 'Clearer words') id`;
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };

await check("a member reads the guides and search finds them", async () => {
  await as("authenticated", await member());
  assert((await db.query(`select 1 from horsegpt.help_articles`)).rows.length >= 11, "guides");
  assert((await one(`select slug from horsegpt.help_search('waiver')`)).slug === "barn-waivers", "search");
});

await check("staff add, change and hide a guide, and the log keeps it", async () => {
  const boss = await admin(); const reader = await member();
  await as("authenticated", boss);
  const { id } = await one(SAVE, [null, "stall-cards", "Stall cards", "1. Print them", true]);
  await as("authenticated", reader);
  assert((await one(`select title from horsegpt.help_articles where id = $1`, [id])).title === "Stall cards", "shown");
  await as("authenticated", boss);
  await one(SAVE, [id, "other-name", "Stall cards", "1. Print them all", false]);
  await as("authenticated", reader);
  assert(!(await one(`select 1 from horsegpt.help_articles where id = $1`, [id])), "hidden");
  await asOwner();
  const kept = await one(`select slug, body, updated_by from horsegpt.help_articles where id = $1`, [id]);
  assert(kept.slug === "stall-cards" && kept.body === "1. Print them all" && kept.updated_by === boss, "address kept, words changed");
  assert((await db.query(`select 1 from horsegpt.audit_log where action like 'guide.%' and target_id = $1`, [id])).rows.length === 2, "logged twice");
});

await check("a member can't change a guide", async () => {
  await as("authenticated", await member());
  await mustFail(SAVE, [null, "mine", "Mine", "Words", true]);
});

await finish();
