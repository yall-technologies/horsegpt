-- Undo for 20261217120500_horsegpt_foal_watch.sql. Takes the 'foal_watch_sign' kind back out. Records already
-- saved with that kind are kept (and so is the kind): the care records table points at it, and logged signs are
-- the member's own data. Remove those records first if you really want the kind gone.
begin;
delete from horsegpt.care_record_kinds k
 where k.kind = 'foal_watch_sign' and k.area_code = 'breeding'
   and not exists (select 1 from horsegpt.care_records r where r.kind = k.kind and r.area_code = k.area_code);
delete from supabase_migrations.schema_migrations where version = '20261217120500';
commit;
