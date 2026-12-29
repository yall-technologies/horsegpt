// The care facts, run AS the signed-in role. Every check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_care_facts.mjs
import { check, db, as, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, member } from "./harness/chat_support-helpers.mjs";

const TOPICS = `(select btrim(split_part(line, '=', 1)) from horsegpt.system_settings s, unnest(string_to_array(s.value #>> '{}', E'\\n')) line where s.key = 'chat_care_topics')`;

await check("every topic on Admin's list has facts, each with its page and the page's own words", async () => {
  await asOwner();
  const empty = await db.query(`select t from (select * from ${TOPICS} x(t)) y where not exists (select 1 from horsegpt.known_facts k where k.subject_ref = y.t and k.trust_level = 5 and k.status = 'official')`);
  expect(empty.rows.length === 0, `no facts for ${empty.rows.map((r) => r.t)}`);
  const bare = await one(`select count(*)::int as n from horsegpt.known_facts k left join horsegpt.web_sources w on w.id = k.source_id where k.subject_ref in ${TOPICS} and (w.url_canonical !~ '^https://' or w.id is null or w.title is null or k.quote is null)`);
  expect(bare.n === 0, "a care fact has no page or no quotation");
});
await check("a member reads the care facts and can't change them", async () => {
  const a = await member();
  await as("authenticated", a);
  expect((await one(`select count(*)::int as n from horsegpt.known_facts where subject_ref = 'Deworming a horse'`)).n > 0, "a member can't read them");
  const done = await db.query(`update horsegpt.known_facts set value = 'x' where subject_ref = 'Deworming a horse'`).catch(() => ({ rowCount: 0 }));
  expect(done.rowCount === 0, "a member changed one");
});
await check("a page the AI read later never outranks them", async () => {
  await as("service_role", null);
  const src = await one(`select source_id as id from horsegpt.svc_source_upsert(p_url => 'https://example.test/worms', p_title => 'A blog')`);
  const got = await one(`select outcome from horsegpt.svc_fact_record('other', 'Deworming a horse', 'adult_horses', 'Every month.', null, null, $1, 'Every month.', null, 2::smallint, 'other', 'research', null)`, [src.id]);
  expect(got.outcome === "conflict", "it was taken as new");
  expect((await one(`select status from horsegpt.known_facts where subject_ref = 'Deworming a horse' and field = 'adult_horses' and trust_level = 5`)).status === "official", "the care fact was put in doubt");
});
await finish();
