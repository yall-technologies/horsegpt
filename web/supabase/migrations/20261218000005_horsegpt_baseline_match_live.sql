-- Starting file, part 5: small corrections so a fresh copy matches live exactly.
-- Found Dec 19 by comparing a fresh copy built from parts 0-4 against live, object by object
-- (tables, columns, functions, access rules, triggers, indexes, constraints, grants, jobs, buckets).
-- On live these are already true, so this part changes nothing there; it only fixes fresh copies.
--
-- 1. yalls_id.identity_links: live forces row security, has the yalls_id lookup index, and gives
--    members no direct access (from 20261217263000_yalls_id_identity_links, archived).
alter table yalls_id.identity_links force row level security;
create index if not exists identity_links_yalls_id_idx on yalls_id.identity_links (yalls_id);
revoke all on yalls_id.identity_links from public, anon, authenticated;
--
-- 2. Mail functions (another system's, kept as they are on live): live lets only the server run
--    them (20261212032359_sy034_mailbox_functions_server_only). A fresh copy's default grants in
--    the public schema would let signed-out visitors run them, so take that back here.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('mail_ack','mail_beat','mail_poll','mail_send')
  loop
    execute format('revoke execute on function %s from anon, authenticated', f);
  end loop;
end $$;
--
-- 3. AI jobs list (horsegpt.ai_jobs): a setup list that part 3 missed (it has an updated_by column, so the
--    Dec 17 reader skipped it). Live has these 6 rows, all switched off; part 3's two AI helpers point at
--    'quick'. Copied from live on Dec 19 (updated_by left empty: no member data).
insert into horsegpt.ai_jobs (job, label, description, provider, model, fallback_provider, fallback_model,
  enabled, no_training_confirmed, plan_required, in_picker, sort, max_cost_usd, updated_at) values
  ('quick',    'Quick answer',     'Fast answers for everyday questions',        'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, true,  10, null, '2026-12-16T00:55:56.471154+00:00'),
  ('deep',     'Deep answer',      'Longer search that reads more sources',      'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, true,  20, null, '2026-12-16T00:55:56.471154+00:00'),
  ('vet',      'Vet and health',   'Health questions; your vet decides',         'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, true,  30, null, '2026-12-16T00:55:56.471154+00:00'),
  ('pedigree', 'Pedigree',         'Registry and pedigree questions',            'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, true,  40, null, '2026-12-16T00:55:56.471154+00:00'),
  ('vision',   'Photos and video', 'Reads photos and video frames',              'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, false, 50, null, '2026-12-16T00:55:56.471154+00:00'),
  ('upload',   'Read files',       'Reads attached files for the upload review', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, false, null, false, 60, null, '2026-12-16T00:55:56.471154+00:00')
on conflict (job) do nothing;
