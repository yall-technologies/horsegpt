-- Time the /wiki calls as a signed-in (non-admin) member. Read-only; rolls back.
\timing on
begin;
select set_config('request.jwt.claims', json_build_object('sub', a.user_id, 'role', 'authenticated')::text, true)
  from horsegpt.accounts a where a.status = 'active' and not ('admin' = any(coalesce(a.roles::text[], '{}'))) order by a.user_id limit 1;
set local role authenticated;
select horsegpt.is_member() as member, horsegpt.is_admin() as admin;
select * from horsegpt.wiki_stats();
select subject_kind, subject_ref, facts, total from horsegpt.wiki_subjects(null, null, 40, 0) limit 3;
select subject_kind, subject_ref, facts, total from horsegpt.wiki_subjects('horse', null, 40, 0) limit 3;
select subject_kind, subject_ref, facts, total from horsegpt.wiki_subjects(null, 'Fame', 40, 0) limit 3;
select subject_kind, subject_ref, facts, total from horsegpt.wiki_subjects('event', 'Stampede', 40, 0) limit 3;
rollback;
