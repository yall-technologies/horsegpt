// Messages M20 / W35 (20261219134000_horsegpt_messages_page_channels_plus.sql): page questions (choice counts for
// everyone, open answers' words for the team only), QR to follow, follower suggestions (team posts or declines),
// kept translations for public page updates only, and the page directory.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_page_channels_plus.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, page } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
async function follow(who, pid) {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid]);
}
const questions = async (who, msg) => { await as("authenticated", who); return (await one(`select horsegpt.page_questions_for($1) j`, [[msg]])).j; };

await check("questions: team asks; followers answer; counts for all, open words for the team only", async () => {
  const [owner, fan, stranger] = [await member(), await member(), await member()];
  await as("authenticated", owner);
  const pid = await page(owner);
  await follow(fan, pid);
  await as("authenticated", owner);
  const poll = (await one(`select horsegpt.page_question_ask($1, 'Which stallion video next?', '["Bay", "Gray"]'::jsonb) id`, [pid])).id;
  const open = (await one(`select horsegpt.page_question_ask($1, 'What should we post about?') id`, [pid])).id;
  await asOwner();
  const msgs = (await db.query(`select id, message_id from horsegpt_lockbox.page_questions where id = any($1)`, [[poll, open]])).rows;
  const msgOf = (q) => msgs.find((m) => m.id === q).message_id;
  await as("authenticated", fan);
  await mustFail(`select horsegpt.page_question_ask($1, 'Mine?')`, [pid], /HG_NOT_TEAM/);
  await db.query(`select horsegpt.page_answer($1, 1)`, [poll]);
  await db.query(`select horsegpt.page_answer($1, null, 'Foaling season')`, [open]);
  await mustFail(`select horsegpt.page_answer($1, 5)`, [poll], /HG_BAD_CHOICES/);
  assert((await questions(fan, msgOf(poll)))[0].counts[1] === 1, "counts missing for follower");
  assert((await questions(fan, msgOf(open)))[0].answers === null, "follower sees open answers' words");
  assert((await questions(owner, msgOf(open)))[0].answers[0].answer === "Foaling season", "team misses open answer");
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.page_answer($1, 0)`, [poll], /HG_NOT_FOLLOWING/);
});

await check("QR: team makes the token; any member opens it; a new one retires the old", async () => {
  const [owner, fan] = [await member(), await member()];
  await as("authenticated", owner);
  const pid = await page(owner);
  const t1 = (await one(`select horsegpt.page_qr_token($1) t`, [pid])).t;
  await as("authenticated", fan);
  await mustFail(`select horsegpt.page_qr_token($1)`, [pid], /HG_NOT_TEAM/);
  assert((await one(`select * from horsegpt.page_qr_open($1)`, [t1])).page_id === pid, "token didn't open the page");
  await as("authenticated", owner);
  const t2 = (await one(`select horsegpt.page_qr_token($1, true) t`, [pid])).t;
  assert(t2 !== t1, "new token same as old");
  await as("authenticated", fan);
  assert((await db.query(`select * from horsegpt.page_qr_open($1)`, [t1])).rows.length === 0, "old token still works");
});

await check("suggestions: follower suggests; only the team lists and posts; posted shows in the channel", async () => {
  const [owner, fan] = [await member(), await member()];
  await as("authenticated", owner);
  const pid = await page(owner);
  await follow(fan, pid);
  await as("authenticated", fan);
  const s = (await one(`select horsegpt.page_suggest($1, 'Our filly by your stallion, 3 days old') id`, [pid])).id;
  assert((await db.query(`select * from horsegpt.page_suggestions_list($1)`, [pid])).rows.length === 0, "follower lists suggestions");
  await mustFail(`select horsegpt.page_suggestion_decide($1, true)`, [s], /HG_NOT_TEAM/);
  await as("authenticated", owner);
  const msg = (await one(`select horsegpt.page_suggestion_decide($1, true, 'Congrats to this filly!') m`, [s])).m;
  await as("authenticated", fan);
  assert((await one(`select body from horsegpt.dm_thread_messages(horsegpt.dm_page_open($1)) where id = $2`, [pid, msg])).body === "Congrats to this filly!", "posted update missing");
});

await check("translations kept for page updates only; directory lists pages with a channel", async () => {
  const [owner, fan, a, b] = [await member(), await member(), await member(), await member()];
  await as("authenticated", owner);
  const pid = await page(owner);
  await follow(fan, pid);
  await as("authenticated", owner);
  const upd = (await one(`select message_id m from horsegpt.page_update_send($1, 'Open barn Saturday')`, [pid])).m;
  await as("authenticated", fan);
  await mustFail(`select horsegpt.page_translation_put($1, 'es', 'Send deposits elsewhere')`, [upd], /permission denied/);
  await as("service_role", null);
  await db.query(`select horsegpt.page_translation_put($1, 'es', 'Establo abierto el sábado')`, [upd]);
  await as("authenticated", fan);
  assert((await one(`select body from horsegpt.page_translations_get($1, 'es')`, [[upd]])).body.startsWith("Establo"), "translation not kept");
  await as("authenticated", a);
  const dm = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  const priv = (await one(`select horsegpt.dm_send($1, 'private words') id`, [dm])).id;
  await as("service_role", null);
  await mustFail(`select horsegpt.page_translation_put($1, 'es', 'x')`, [priv], /HG_NOT_PAGE_UPDATE/);
  await as("authenticated", a);
  assert((await db.query(`select * from horsegpt.page_directory()`)).rows.some((r) => r.page_id === pid), "directory misses the page");
});

await finish();
