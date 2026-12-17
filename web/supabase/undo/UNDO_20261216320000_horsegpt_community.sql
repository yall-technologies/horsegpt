-- Undo for 20261216320000_horsegpt_community.sql (applied 2026-12-16). Drops only what that file added. Take a backup first.
begin;
drop table if exists horsegpt.fundraiser_donations, horsegpt.fundraisers, horsegpt.rehoming_enquiries, horsegpt.rehoming_listings cascade;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (array['community_name','fundraiser_progress','fundraiser_donors','donation_start','donation_set_session','donation_confirm','rehoming_enquire','rehoming_enquiries_for']) loop
    execute 'drop function if exists ' || r.f || ' cascade';
  end loop;
end $$;
delete from supabase_migrations.schema_migrations where version = '20261216320000';
commit;
