// Messages W19 (20261219120000_horsegpt_messages_translate.sql): the translate call only gets text of messages I can
// read; auto-translate is per member per conversation, from the Admin language list; the prompt row exists.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_translate.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };

await check("message text for translation: mine and my conversations only, never someone else's", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  const id = (await one(`select horsegpt.dm_send_ex($1, 'La yegua está lista') id`, [t])).id;
  await as("authenticated", b);
  assert((await rows(`select * from horsegpt.dm_message_texts($1)`, [[id]])).length === 1, "member can't read text");
  await as("authenticated", c);
  assert((await rows(`select * from horsegpt.dm_message_texts($1)`, [[id]])).length === 0, "outsider read text");
});

await check("auto-translate: per member, only Admin's languages, others unaffected", async () => {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_auto_translate_set($1, 'es')`, [t]);
  await mustFail(`select horsegpt.dm_auto_translate_set($1, 'xx')`, [t], /HG_BAD_LANGUAGE/);
  assert((await one(`select horsegpt.dm_auto_translate($1) l`, [t])).l === "es", "not kept");
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_auto_translate($1) l`, [t])).l === null, "changed the other member");
  await asOwner();
  assert((await rows(`select 1 from horsegpt.prompts where key = 'messages.translate' and active`)).length === 1, "prompt missing");
});

await finish();
