// Messages M21 / W36 (20261219135000_horsegpt_messages_everywhere.sql): chat backgrounds from the Admin list or my own
// photo in this chat, nicknames in 1:1 chats, the text fallback number (only my own emergency contacts), and storage
// by chat and kind (my own uploads only).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_everywhere.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const linkOf = async (u) => { await asOwner(); return (await one(`select link_id from horsegpt_lockbox.links where user_id = $1`, [u])).link_id; };
async function pair() {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_send($1, 'Hi')`, [t]);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_answer_request($1, true)`, [t]);
  return { a, b, t };
}

await check("backgrounds: anyone in the chat picks from the list or their own photo here; others can't", async () => {
  const { a, b, t } = await pair();
  const c = await member();
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_theme_set($1, 'hay', null)`, [t]);
  await mustFail(`select horsegpt.dm_theme_set($1, 'rainbow_fade', null)`, [t], /HG_BAD_THEME/);
  await mustFail(`select horsegpt.dm_theme_set($1, null, $2)`, [t, `${t}/${a}/x.jpg`], /HG_BAD_PHOTO/);
  await as("authenticated", a);
  const th = await one(`select * from horsegpt.dm_theme_get($1)`, [t]);
  assert(th.key === "hay" && th.color === "#FBEFD0", `theme wrong ${JSON.stringify(th)}`);
  await db.query(`select horsegpt.dm_theme_set($1, null, $2)`, [t, `${t}/${a}/bg.jpg`]);
  await as("authenticated", c);
  await mustFail(`select horsegpt.dm_theme_set($1, 'hay', null)`, [t], /Thread not found/);
  assert((await rows(`select * from horsegpt.dm_theme_get($1)`, [t])).length === 0, "stranger reads the background");
  await mustFail(`select horsegpt.dm_theme_save('sky', 'Sky', '#AACCEE', null, null, 1, true)`, [], /Admins only/);
  const ad = await (async () => { await asOwner(); return newAdmin(); })();
  await as("authenticated", ad);
  await db.query(`select horsegpt.dm_theme_save('sky', 'Sky', '#AACCEE', null, null, 1, true)`);
  await mustFail(`select horsegpt.dm_theme_save('fade', 'Fade', 'linear-gradient(red, blue)', null, null, 1, true)`, [], /check constraint/);
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action = 'messages.theme' and target_id = 'sky'`)).n === 1, "theme save not logged");
});

await check("nicknames: either person in a 1:1 names the other; in groups only admins name others", async () => {
  const { a, b, t } = await pair();
  const bl = await linkOf(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_label_set($1, $2, 'ignored', 'Doc')`, [t, bl]);
  const list = await rows(`select * from horsegpt.dm_chat_members($1)`, [t]);
  const them = list.find((m) => !m.me);
  assert(them.nickname === "Doc" && them.label === null, `nickname wrong ${JSON.stringify(list)}`);
  const [owner, x, y] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Nick Club", "open", "members");
  for (const who of [x, y]) await joinActive(g.id, who);
  let gt;
  for (const who of [owner, x, y]) { await as("authenticated", who); gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t; }
  const yl = await linkOf(y);
  await as("authenticated", x);
  await mustFail(`select horsegpt.dm_label_set($1, $2, null, 'Shorty')`, [gt, yl], /HG_NOT_ALLOWED/);
});

await check("text fallback: only a number I saved as an emergency contact for this person", async () => {
  const { a, b, t } = await pair();
  await asOwner();
  await db.query(`update auth.users set phone = '15551230000' where id = $1`, [b]);
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_text_fallback($1) p`, [t])).p === null, "number without an emergency contact");
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.emergency_contacts (user_id, name, relation, phone, sort) values ($1, 'Sample Contact', 'friend', '(555) 123-0000', 0)`, [a]);
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_text_fallback($1) p`, [t])).p === "(555) 123-0000", "saved number not returned");
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_text_fallback($1) p`, [t])).p === null, "b got a number b never saved");
});

await check("storage: my own uploads by chat and kind; clearing lists only my own files", async () => {
  const { a, b, t } = await pair();
  await asOwner();
  await db.query(`alter table storage.objects add column if not exists metadata jsonb`);
  await db.query(`insert into storage.objects (bucket_id, name, owner, metadata) values
    ('dm-media', $1, $4, '{"mimetype": "image/jpeg", "size": 2000}'), ('dm-media', $2, $4, '{"mimetype": "video/mp4", "size": 9000}'),
    ('dm-media', $3, $5, '{"mimetype": "image/jpeg", "size": 7000}')`,
    [`${t}/${a}/p.jpg`, `${t}/${a}/v.mp4`, `${t}/${b}/q.jpg`, a, b]);
  await as("authenticated", a);
  const s = await rows(`select * from horsegpt.member_storage_by_chat()`);
  assert(s.length === 2 && s[0].kind === "videos" && Number(s[0].bytes) === 9000 && s[1].kind === "photos" && Number(s[1].bytes) === 2000, `storage wrong ${JSON.stringify(s)}`);
  const p = await rows(`select * from horsegpt.dm_storage_paths($1, 'photos') p`, [t]);
  assert(p.length === 1 && p[0].p === `${t}/${a}/p.jpg`, `paths wrong ${JSON.stringify(p)}`);
  assert((await rows(`select * from horsegpt.dm_storage_paths(null, null)`)).length === 2, "all my files not listed");
  await mustFail(`select * from horsegpt.dm_storage_paths(null, 'secrets')`, [], /HG_BAD_KIND/);
});

await finish();
