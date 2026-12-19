-- HELD, NOT APPLIED. Switches live's list of changes over to the clean starting file.
-- Waits for Kinnon's go by name, and for a full backup of HorseGPT APP taken and checked first.
-- What it does, in one transaction:
--   1. Keeps the whole old list, unchanged, as a record table (supabase_migrations.schema_migrations_record_20261219).
--   2. Takes the 125 HorseGPT entries off the live list (they stay in the record table and their files stay in
--      web/supabase/migrations_archive_20261217).
--   3. Records the 7 starting-file parts (20261218000000 to 20261218000006) as applied. Nothing in them is run:
--      live already is what they describe (proven Dec 19, object by object).
--   4. Leaves the 7 entries that belong to other systems (mail, fleet_ops, yalls_id) exactly as they are.
-- It changes no table, function, access rule or row of member data. Undo: bundles/20261219_history_switch_undo.sql
begin;
do $$ begin
  if to_regclass('supabase_migrations.schema_migrations_record_20261219') is not null then
    raise exception 'record table already exists: the switch has already run';
  end if;
  if (select count(*) from supabase_migrations.schema_migrations) <> 132 then
    raise exception 'live list is not the 132 entries counted on Dec 19; stop and recount';
  end if;
end $$;
create table supabase_migrations.schema_migrations_record_20261219 as
  select * from supabase_migrations.schema_migrations;
delete from supabase_migrations.schema_migrations
 where version not in ('20261124075007','20261124075013','20261124192739','20261124193252',
                       '20261124194450','20261212032359','20261216030142');
insert into supabase_migrations.schema_migrations (version, name, statements) values
  ('20261218000000','horsegpt_baseline_roles','{}'),
  ('20261218000001','horsegpt_baseline_structure','{}'),
  ('20261218000002','horsegpt_baseline_storage_jobs_auth','{}'),
  ('20261218000003','horsegpt_baseline_setup_lists','{}'),
  ('20261218000004','three_way_match_readonly_role','{}'),
  ('20261218000005','horsegpt_baseline_match_live','{}'),
  ('20261218000006','horsegpt_baseline_learn_starter','{}');
do $$ begin
  if (select count(*) from supabase_migrations.schema_migrations) <> 14 then
    raise exception 'expected 14 entries after the switch';
  end if;
end $$;
commit;
