-- Undo for 20261216330000_horsegpt_events_extra.sql (applied 2026-12-16). Drops only what that file added. Take a backup first.
begin;
drop policy if exists horsegpt_event_media_insert on storage.objects;
drop policy if exists horsegpt_event_media_select on storage.objects;
drop policy if exists horsegpt_event_media_delete on storage.objects;
-- event-media bucket: left in place if it holds files (archive, don't delete); remove by hand only if empty.
delete from storage.buckets b where b.id = 'event-media' and not exists (select 1 from storage.objects o where o.bucket_id = 'event-media');
drop table if exists horsegpt.event_streams, horsegpt.event_saves, horsegpt.venue_map_pins, horsegpt.event_visit_info, horsegpt.event_ticket_types cascade;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'horsegpt' and p.proname = any (array['guard_venue_pins','timing_upload_publish']) loop
    execute 'drop function if exists ' || r.f || ' cascade';
  end loop;
end $$;
delete from supabase_migrations.schema_migrations where version = '20261216330000';
commit;
