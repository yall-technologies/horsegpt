-- Undo for 20261216340000_horsegpt_racing_cattle_ads.sql (applied 2026-12-16). Drops only what that file added. Take a backup first.
begin;
drop table if exists horsegpt.business_enquiries, horsegpt.stock_health_notes, horsegpt.stock_use_log, horsegpt.stock_animals, horsegpt.race_picks, horsegpt.race_entries, horsegpt.race_cards cascade;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (array['race_card_picks','race_card_results','race_entry_form','race_leaderboard_rows','race_pick_check','business_enquiry_create','member_initials']) loop
    execute 'drop function if exists ' || r.f || ' cascade';
  end loop;
end $$;
delete from supabase_migrations.schema_migrations where version = '20261216340000';
commit;
