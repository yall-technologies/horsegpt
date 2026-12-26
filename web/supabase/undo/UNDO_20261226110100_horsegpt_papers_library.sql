-- Undo of 20261226110100_horsegpt_papers_library.sql. The pins go with the column; no file or saved line is touched.
drop trigger if exists uploads_room on horsegpt.uploads;
drop function if exists horsegpt.uploads_room_guard();
drop function if exists horsegpt.upload_lines_save_own(uuid, jsonb);
drop function if exists horsegpt.upload_type_lines(uuid, text);
drop function if exists horsegpt.upload_restore(uuid);
drop function if exists horsegpt.papers_room();
drop function if exists horsegpt.papers_missing();
drop function if exists horsegpt.papers_find(text, text, text, uuid, integer, integer);
drop function if exists horsegpt.paper_ends_on(uuid);
alter table horsegpt.uploads drop column if exists pinned_at;
create or replace function horsegpt.records_fact_disputes()
returns trigger language plpgsql security definer set search_path = '' as $function$
begin
  if exists (select 1 from horsegpt.facts f
             where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
               and f.id <> new.id and f.status in ('current', 'disputed')
               and lower(btrim(f.value)) <> lower(btrim(new.value))) then
    update horsegpt.facts f set status = 'disputed'
     where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
       and f.status in ('current', 'disputed');
  end if;
  return null;
end $function$;
