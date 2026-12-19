// Messages M11 / W22-W23 (20261219123000_horsegpt_messages_media.sql): new media pieces stay in the sender's folder,
// photo descriptions (sender only), media tab + photo search, albums, low-data choices, admin-run stickers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_media.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function club() {
  const [owner, a, out] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Media Club", "open");
  await joinActive(g.id, a);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  return { owner, a, out, t };
}
const send = async (t, pieces) => (await one(`select horsegpt.dm_send_ex($1, null, $2::jsonb) id`, [t, JSON.stringify(pieces)])).id;

await check("pieces: video notes, HD, previews, live photos and trims pass inside my folder; anything outside or malformed is refused", async () => {
  const { owner, a, t } = await club();
  await as("authenticated", owner);
  const dir = `${t}/${owner}/`;
  await send(t, [
    { kind: "photo", path: `${dir}p.jpg`, quality: "hd", preview: `${dir}p-small.jpg`, live: `${dir}p.mov`, alt: "Bay mare at the gate" },
    { kind: "video_note", path: `${dir}v.webm`, seconds: 12 },
    { kind: "voice", path: `${dir}a.webm`, trim_start_ms: 500, trim_end_ms: 4000 },
  ]);
  const bad = [
    { kind: "photo", path: `${t}/${a}/p.jpg` },
    { kind: "photo", path: `${dir}p.jpg`, preview: `${t}/${a}/s.jpg` },
    { kind: "video", path: `${dir}v.mp4`, live: `${dir}l.mov` },
    { kind: "photo", path: `${dir}p.jpg`, quality: "ultra" },
    { kind: "voice", path: `${dir}a.webm`, trim_start_ms: 900, trim_end_ms: 100 },
    { kind: "photo", path: `${dir}p.jpg`, alt: 7 },
    { kind: "gif", path: `${dir}g.gif` },
    { kind: "sticker", path: "x/y.png", sticker: "not-an-id" },
  ];
  for (const b of bad) await mustFail(`select horsegpt.dm_send_ex($1, null, $2::jsonb)`, [t, JSON.stringify([b])], /HG_BAD_ATTACHMENT/);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '50'::jsonb where key = 'messages_alt_text_max_chars'`);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.dm_send_ex($1, null, $2::jsonb)`, [t, JSON.stringify([{ kind: "photo", path: `${dir}q.jpg`, alt: "x".repeat(51) }])], /HG_BAD_ATTACHMENT/);
});

await check("descriptions: the sender adds and clears one later; nobody else can (BL-ST alt text)", async () => {
  const { owner, a, t } = await club();
  await as("authenticated", owner);
  const path = `${t}/${owner}/p.jpg`;
  const m = await send(t, [{ kind: "photo", path }]);
  await db.query(`select horsegpt.dm_set_alt($1, $2, ' Gray gelding loading ')`, [m, path]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_set_alt($1, $2, 'mine now')`, [m, path], /Photo not found/);
  const seen = await one(`select * from horsegpt.dm_message_pieces($1)`, [m]);
  assert(seen.thread_id === t && !seen.mine && seen.pieces[0].alt === "Gray gelding loading", "pieces wrong");
  const hit = await rows(`select * from horsegpt.dm_media($1, 'media', 'gelding')`, [t]);
  assert(hit.length === 1 && hit[0].piece.alt === "Gray gelding loading" && !hit[0].mine, `photo search wrong ${JSON.stringify(hit)}`);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_set_alt($1, $2, '')`, [m, path]);
  assert((await rows(`select * from horsegpt.dm_media($1, 'media', 'gelding')`, [t])).length === 0, "cleared description still found");
});

await check("media tab: photos, files, voice and links each in their own list; outsiders and bad kinds refused", async () => {
  const { owner, out, t } = await club();
  await as("authenticated", owner);
  const dir = `${t}/${owner}/`;
  const m1 = await send(t, [{ kind: "photo", path: `${dir}1.jpg` }, { kind: "file", path: `${dir}coggins.pdf`, name: "coggins.pdf" }]);
  await send(t, [{ kind: "voice", path: `${dir}v.webm` }]);
  await db.query(`select horsegpt.dm_send_ex($1, 'Entries: https://example.test/entries and more', '[]'::jsonb)`, [t]);
  const count = async (k, q = null) => (await rows(`select * from horsegpt.dm_media($1, $2, $3)`, [t, k, q])).length;
  assert(await count("media") === 1 && await count("files") === 1 && await count("voice") === 1, "kinds mixed up");
  const links = await rows(`select * from horsegpt.dm_media($1, 'links')`, [t]);
  assert(links.length === 1 && links[0].piece.url === "https://example.test/entries", `links wrong ${JSON.stringify(links)}`);
  assert(await count("files", "coggins") === 1, "file name search failed");
  await mustFail(`select * from horsegpt.dm_media($1, 'everything')`, [t], /HG_BAD_KIND/);
  await as("authenticated", out);
  await mustFail(`select * from horsegpt.dm_media($1, 'media')`, [t], /Thread not found/);
  assert((await rows(`select * from horsegpt.dm_message_pieces($1)`, [m1])).length === 0, "outsider reads a message's pieces");
});

await check("albums: anyone in the chat builds one from the chat's photos; files and outsiders refused; adder or maker removes", async () => {
  const { owner, a, out, t } = await club();
  await as("authenticated", owner);
  const dir = `${t}/${owner}/`;
  const m = await send(t, [{ kind: "photo", path: `${dir}1.jpg` }, { kind: "file", path: `${dir}f.pdf` }]);
  await as("authenticated", a);
  const al = (await one(`select horsegpt.dm_album_create($1, 'Spring show') id`, [t])).id;
  await db.query(`select horsegpt.dm_album_add($1, $2, $3)`, [al, m, `${dir}1.jpg`]);
  await db.query(`select horsegpt.dm_album_add($1, $2, $3)`, [al, m, `${dir}1.jpg`]);
  await mustFail(`select horsegpt.dm_album_add($1, $2, $3)`, [al, m, `${dir}f.pdf`], /HG_NOT_MEDIA/);
  const list = await rows(`select * from horsegpt.dm_albums_for($1)`, [t]);
  assert(list.length === 1 && list[0].items === 1 && list[0].cover === `${dir}1.jpg` && list[0].mine, `album list wrong ${JSON.stringify(list)}`);
  await as("authenticated", out);
  await mustFail(`select horsegpt.dm_album_add($1, $2, $3)`, [al, m, `${dir}1.jpg`], /Album not found/);
  await mustFail(`select * from horsegpt.dm_album_items_list($1)`, [al], /Album not found/);
  await as("authenticated", owner);
  assert((await rows(`select * from horsegpt.dm_album_items_list($1)`, [al]))[0].piece.kind === "photo", "item piece missing");
  await mustFail(`select horsegpt.dm_album_remove($1, $2)`, [al, `${dir}1.jpg`], /Not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_album_remove($1, $2)`, [al, `${dir}1.jpg`]);
});

await check("low-data and HD choices are mine alone; stickers: admins run packs, members send only active ones", async () => {
  const { owner, a, t } = await club();
  await as("authenticated", a);
  assert(!(await one(`select * from horsegpt.dm_media_prefs()`)).low_data, "low data should start off");
  await db.query(`select horsegpt.dm_media_prefs_set(true, true)`);
  assert((await one(`select * from horsegpt.dm_media_prefs()`)).low_data, "low data not kept");
  await as("authenticated", owner);
  assert(!(await one(`select * from horsegpt.dm_media_prefs()`)).low_data, "choice leaked to another member");
  await mustFail(`select horsegpt.sticker_pack_save(null, 'Barn pack', true)`, [], /Admins only/);
  await asOwner();
  const boss = await newAdmin();
  await as("authenticated", boss);
  const pack = (await one(`select horsegpt.sticker_pack_save(null, 'Barn pack', true) id`)).id;
  await mustFail(`select horsegpt.sticker_item_add($1, 'elsewhere/a.png', 'Hay')`, [pack], /HG_BAD_PATH/);
  const item = (await one(`select horsegpt.sticker_item_add($1, $2, 'Hay') id`, [pack, `${pack}/hay.png`])).id;
  await as("authenticated", owner);
  const packs = await rows(`select * from horsegpt.sticker_packs_list()`);
  assert(packs.some((p) => p.id === pack && p.items[0].id === item), "member can't see the pack");
  const sticker = { kind: "sticker", path: `${pack}/hay.png`, sticker: item };
  await send(t, [sticker]);
  await mustFail(`select horsegpt.dm_send_ex($1, null, $2::jsonb)`, [t, JSON.stringify([{ ...sticker, path: `${pack}/other.png` }])], /HG_BAD_ATTACHMENT/);
  await as("authenticated", boss);
  await db.query(`select horsegpt.sticker_pack_save($1, null, false)`, [pack]);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.dm_send_ex($1, null, $2::jsonb)`, [t, JSON.stringify([sticker])], /HG_BAD_ATTACHMENT/);
  assert(!(await rows(`select * from horsegpt.sticker_packs_list()`)).some((p) => p.id === pack), "inactive pack shown to members");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action like 'messages.sticker%' and target_id = $1`, [pack])).n === 3, "sticker edits not logged");
});

await finish();
