// Row security for 20261226169991 to 169993: files, facts, draws, a business page and a notebook, each in one call.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_calls_together_2.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { sha, horse as uploadHorse } from "./harness/uploads-helpers.mjs";
import { q, one, n, expect, member, admin, producer, event, enter, horse } from "./harness/horses_results-helpers.mjs";

const file = (uid, name, extra = {}) => ({ path: `${uid}/${randomUUID()}.jpg`, mime: "image/jpeg", size: 1000, sha256: sha(randomUUID()), name, ...extra });
const MANY = `select * from horsegpt.upload_create_many($1::jsonb, p_kind_hint => $2, p_animal_id => $3, p_file_on_horse => $4)`;
const many = (files, kind = null, animal = null, onHorse = false) => q(MANY, [JSON.stringify(files), kind, animal, onHorse]);

await check("signed out: every new call is refused; the facts call is refused to members too", async () => {
  const calls = [`horsegpt.upload_create_many('[]')`, `horsegpt.svc_facts_record('[]')`, `horsegpt.event_draw_times('{}')`,
    `horsegpt.directory_page_summary('LX')`, `horsegpt.knowledge_notebook_add('a', 'b')`];
  const me = await member();
  await as("anon", null);
  for (const c of calls) await mustFail(`select ${c}`, [], /permission denied/);
  await as("authenticated", me);
  await mustFail(`select ${calls[1]}`, [], /permission denied/);
});

await check("files: kept in order, private to the member, each one queued to be read", async () => {
  const me = await member(), other = await member();
  await as("authenticated", me);
  const got = await many(["p1", "p2", "p3"].map((x) => file(me, x)));
  expect(got.length === 3 && got.every((r, i) => r.ord === i + 1 && r.upload_id && !r.duplicate && r.problem === null), JSON.stringify(got));
  const kept = await q(`select file_name from horsegpt.uploads order by created_at`);
  expect(kept.map((r) => r.file_name).join() === "p1,p2,p3", "pages out of order: " + JSON.stringify(kept));
  expect((await n(`select count(*) n from horsegpt.extraction_jobs`)) === 3, "not all queued");
  await as("authenticated", other);
  expect((await n(`select count(*) n from horsegpt.uploads`)) === 0, "another member sees the files");
});

await check("files: the same file again points at the first copy, never at another member's", async () => {
  const me = await member(), other = await member();
  const f = file(me, "one");
  await as("authenticated", me);
  const [first] = await many([f]);
  const [again] = await many([{ ...f, path: `${me}/copy.jpg` }]);
  expect(again.duplicate && again.upload_id === first.upload_id && again.first_path === f.path, JSON.stringify(again));
  await as("authenticated", other);
  const [theirs] = await many([{ ...f, path: `${other}/x.jpg` }]);
  expect(!theirs.duplicate && theirs.upload_id !== first.upload_id && theirs.first_path === `${other}/x.jpg`, "another member's file was matched");
});

await check("files: stops at the first refused one and keeps those before it; the daily limit and folder rule still hold", async () => {
  const me = await member(), other = await member();
  await as("authenticated", me);
  const got = await many([file(me, "ok"), file(other, "someone else's folder"), file(me, "never tried")]);
  expect(got.length === 2 && got[0].upload_id && !got[1].upload_id && /check constraint/.test(got[1].problem), JSON.stringify(got));
  expect((await n(`select count(*) n from horsegpt.uploads`)) === 1, "the first file wasn't kept, or a later one was");
  await asOwner(); await db.query(`update horsegpt.system_settings set value = '2'::jsonb where key = 'uploads_per_day'`);
  await as("authenticated", me);
  const more = await many([file(me, "second"), file(me, "over"), file(me, "over 2")]);
  expect(more.length === 2 && more[0].upload_id && /HG_UPLOAD_LIMIT/.test(more[1].problem), JSON.stringify(more));
});

await check("files on a horse: only its owner or someone who can edit it; nothing is saved for anyone else", async () => {
  const me = await member(), other = await member();
  const mine = await uploadHorse(me, "Sample Noble Grove", "members");
  await as("authenticated", other);
  await mustFail(MANY, [JSON.stringify([file(other, "x")]), "registration_certificate", mine, true], /HG_NOT_YOURS/);
  await mustFail(MANY, [JSON.stringify([file(other, "x")]), "registration_certificate", null, true], /HG_NOT_YOURS/);
  expect((await n(`select count(*) n from horsegpt.uploads`)) === 0, "a refused file was saved");
  // Without the horse part, one call answers just as upload_create did for a horse that isn't theirs.
  const f = file(other, "y"); let old = null;
  await db.query("savepoint o");
  try { await db.query(`select * from horsegpt.upload_create($1, $2, $3, $4, $5, null, $6)`, [f.path, f.mime, f.size, f.sha256, f.name, mine]); } catch (e) { old = e.message; }
  await db.query("rollback to savepoint o");
  const [now] = await many([f], null, mine);
  expect(now.problem === old, `one by one said ${old}, together said ${now.problem}`);
  await as("authenticated", me);
  const [done] = await many([file(me, "z", { title: "Papers" })], "registration_certificate", mine, true);
  const row = await one(`select animal_id, kind_hint, title from horsegpt.uploads where id = $1`, [done.upload_id]);
  expect(row.animal_id === mine && row.kind_hint === "registration_certificate" && row.title === "Papers", JSON.stringify(row));
});

await check("facts: server only, and one refused fact doesn't stop the others", async () => {
  await as("service_role", null);
  const src = (await one(`select source_id from horsegpt.svc_source_upsert('https://example.test/a', 'T')`)).source_id;
  const f = (field, value, extra = {}) => ({ subject_kind: "horse", subject_ref: "SAMPLE-1", field, value, source_id: src, quote: "q", trust_level: 2, refresh_class: "other", ...extra });
  const got = await q(`select * from horsegpt.svc_facts_record($1::jsonb)`, [JSON.stringify([f("sire", "Sample Sire"), f("dam", "X", { source_id: null }), f("color", "Bay")])]);
  expect(got.length === 3 && got[0].outcome === "new" && /HG_NO_SOURCE/.test(got[1].problem) && got[2].outcome === "new", JSON.stringify(got));
  const own = await q(`select * from horsegpt.svc_facts_record($1::jsonb, true)`, [JSON.stringify([f("breeder", "Sample Ranch", { trust_level: 3, app_path: "/x" }), f("owner", "Y", { trust_level: 1 })])]);
  expect(own[0].outcome === "new" && /HG_BAD_TRUST/.test(own[1].problem), JSON.stringify(own));
});

await check("draws: only classes with a draw the member may see, and never a name", async () => {
  const p = await producer(), a = await member(), m = await member();
  const drawn = await event(p), not = await event(p), draft = await event(p);
  await enter(a, drawn, { animal: await horse(a, { visibility: "private" }) }); await enter(a, draft);
  await as("authenticated", p); await db.query(`select horsegpt.producer_draw_class($1, 1)`, [drawn.cls]); await db.query(`select horsegpt.producer_draw_class($1, 1)`, [draft.cls]);
  await db.query(`update horsegpt.events set status = 'draft' where id = $1`, [draft.event]);
  await as("authenticated", m);
  const got = await q(`select * from horsegpt.event_draw_times($1)`, [[not.cls, drawn.cls, draft.cls, randomUUID()]]);
  expect(got.length === 1 && got[0].class_id === drawn.cls && got[0].draw_position === 1, JSON.stringify(got));
  expect(Object.keys(got[0]).sort().join() === "class_id,draw_position,ride_at", "a name came back");
});

await check("business page: same answer as the three calls it replaces; hidden or private pages give nothing", async () => {
  await admin(); const rider = await member(), other = await member();
  await as("service_role", null);
  const id = (await one(`select horsegpt.service_directory_page('LX', 'farm', 'Sample Stables', 'Dallas', 'TX', 'https://dm.example', array['Barrel racing']) id`)).id;
  await as("authenticated", rider);
  const { slug } = await one(`select slug from horsegpt.profiles where id = $1`, [id]);
  await as("authenticated", rider);
  const link = (await one(`select horsegpt.business_link_add($1, 'rides_for') id`, [id])).id;
  const ask = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.directory_page_summary('LX') s`)).s; };
  for (const who of [rider, other]) {
    const s = await ask(who);
    const old = (await q(`select to_jsonb(x) j from horsegpt.business_link_summary($1) x`, [id])).map((r) => r.j);
    expect(s.slug === slug && JSON.stringify(s.links) === JSON.stringify(old) && old.length === 6, JSON.stringify(s));
    expect((s.links.find((l) => l.role === "rides_for").mine_id === link) === (who === rider), "a member got someone else's link");
  }
  const change = async (set) => { await asOwner(); await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`); expect((await db.query(`update horsegpt.profiles set ${set} where id = $1`, [id])).rowCount === 1, "not changed: " + set); };
  await change("visibility = 'private'");
  expect((await ask(other)) === null, "a private page shows");
  await change("visibility = 'members', hidden_at = now()");
  expect((await ask(other)) === null, "a hidden page shows");
});

await check("notebook: all of it saves, only its owner reads it, and a failure halfway leaves nothing", async () => {
  const me = await member(), other = await member();
  await as("authenticated", me);
  const book = (await one(`select horsegpt.knowledge_notebook_add('Sample notes', 'Sample text') id`)).id;
  const parts = async () => [await n(`select count(*) n from horsegpt.knowledge_notebooks where id = $1`, [book]), await n(`select count(*) n from horsegpt.knowledge_docs where notebook_id = $1`, [book]),
    await n(`select count(*) n from horsegpt.knowledge_vault_chunks where notebook_id = $1 and body = 'Sample text'`, [book])].join();
  expect((await parts()) === "1,1,1", "not all saved");
  await as("authenticated", other);
  expect((await parts()) === "0,0,0", "another member reads a private notebook");
  await as("authenticated", me);
  await mustFail(`select horsegpt.knowledge_notebook_add('Halfway', null)`, [], /null value/);
  expect((await n(`select count(*) n from horsegpt.knowledge_notebooks where title = 'Halfway'`)) === 0, "half a notebook was left");
});

await finish();
