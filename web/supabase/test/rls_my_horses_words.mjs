// My Horses E1 / W5 (20261219140000_horsegpt_my_horses_words.sql): one words list with English and Spanish labels;
// visitors and members read it; only admins change it (logged); spoken words match keys in either language; the new
// check on horses uses the list. Covers ST-037 (cuarto de milla) and the database half of ST-054 (yegua alazana).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_words.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };

await check("matching: Spanish and English spellings land on one key, accents and case ignored", async () => {
  const m = await member();
  await as("authenticated", m);
  const r = await one(`select horsegpt.word_match('breed', 'Cuarto de Milla', 'es') a, horsegpt.word_match('breed', 'QH') b,
    horsegpt.word_match('sex', 'yegua', 'es') c, horsegpt.word_match('color', 'ALAZANA', 'es') d, horsegpt.word_match('color', 'alazan', 'en') e,
    horsegpt.word_match('sex', 'unicorn') f`);
  assert(r.a === "quarter_horse" && r.b === "quarter_horse" && r.c === "mare" && r.d === "chestnut" && r.e === "chestnut" && r.f === null, JSON.stringify(r));
});

await check("lists: visitors read them; Spanish labels with English fallback", async () => {
  await as("anon");
  const es = (await one(`select horsegpt.word_lists('es') j`)).j;
  assert(es.sex.some((w) => w.key === "mare" && w.label === "Yegua"), "Spanish sex label missing");
  const fr = (await one(`select horsegpt.word_lists('fr') j`)).j;
  assert(fr.sex.some((w) => w.key === "mare" && w.label === "Mare"), "English fallback missing");
  assert((await one(`select count(*)::int n from horsegpt.word_labels where language = 'es'`)).n > 100, "Spanish labels short");
});

await check("only admins change words, and it is logged; a new language is just rows", async () => {
  const m = await member();
  await as("authenticated", m);
  await mustFail(`select horsegpt.word_save('sex', 'mare', 'fr', 'Jument', '{}')`, [], /Admins only/);
  await mustFail(`insert into horsegpt.word_labels (list, key, language, label) values ('sex', 'mare', 'fr', 'Jument')`, [], /permission denied|row-level security/);
  const ad = await (async () => { await asOwner(); return newAdmin(); })();
  await as("authenticated", ad);
  await db.query(`select horsegpt.word_save('sex', 'mare', 'fr', 'Jument', array['pouliniere'])`);
  assert((await one(`select horsegpt.word_match('sex', 'jument', 'fr') k`)).k === "mare", "new language not matched");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action = 'my_horses.word' and target_id = 'sex:mare'`)).n === 1, "not logged");
});

await check("the new check on horses uses the list", async () => {
  const m = await member();
  await as("authenticated", m);
  const id = (await one(`insert into horsegpt.animals (name, species, sex, jobs) values ('Test Horse', 'horse', 'mare', array['broodmare']) returning id`)).id;
  assert(id, "save refused");
  await asOwner();
  await db.query(`update horsegpt.word_list set active = true where list = 'job'`);
  await db.query(`alter table horsegpt.animals drop constraint animals_sex_check`);
  await mustFail(`update horsegpt.animals set sex = 'unicorn' where id = $1`, [id], /HG_WORD/);
});

await finish();
