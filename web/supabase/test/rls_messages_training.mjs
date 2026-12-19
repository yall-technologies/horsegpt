// Messages BL-12: private messages never train AI. Every AI-training path in the database (functions and views named
// ai_training*, anything granted to a role whose name says training) must not read private messages, group chat rows,
// voice transcripts or message files; and no view anywhere may be built on the message tables.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_training.mjs
import { check, db, asOwner, finish } from "./harness/rls-harness.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const PRIVATE = /dm_messages|group_messages|barn_messages|transcript|dm-media|dm_search|dm_messages_ex|text_optins/i;

await check("AI training functions and views don't read messages, transcripts or message files", async () => {
  await asOwner();
  const fns = await rows(`select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('horsegpt', 'horsegpt_lockbox', 'public') and p.prokind = 'f'
      and (p.proname ilike 'ai_training%' or p.proname ilike '%training_export%'
           or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                      join pg_roles r on r.oid = a.grantee where r.rolname ilike '%train%'))`);
  const views = await rows(`select c.oid::regclass::text name, pg_get_viewdef(c.oid) def from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('v', 'm') and c.relname ilike '%training%'`);
  if (fns.length === 0 && views.length === 0) throw new Error("no AI training paths found: the test would prove nothing");
  const bad = [...fns.map((f) => [f.sig, f.def]), ...views.map((v) => [v.name, v.def])].filter(([, d]) => PRIVATE.test(d)).map(([n]) => n);
  if (bad.length) throw new Error(`training paths that read messages: ${bad.join(", ")}`);
});

await check("no view anywhere is built on the message tables", async () => {
  await asOwner();
  const deps = await rows(`select distinct v.oid::regclass::text view, t.oid::regclass::text tbl from pg_depend d
    join pg_rewrite r on r.oid = d.objid join pg_class v on v.oid = r.ev_class
    join pg_class t on t.oid = d.refobjid join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'horsegpt_lockbox' and t.relname in ('dm_messages', 'dm_threads', 'dm_members', 'group_messages', 'text_optins')
      and v.oid <> t.oid`);
  if (deps.length) throw new Error(`views on message tables: ${deps.map((d) => `${d.view} <- ${d.tbl}`).join(", ")}`);
});

await finish();
