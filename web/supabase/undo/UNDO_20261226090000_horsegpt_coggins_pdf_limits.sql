-- Undoes 20261226090000. Put the older web version back first: the new one reads these rows.
delete from horsegpt.setting_definitions where key in ('coggins_pdf_pages', 'coggins_pdf_letters', 'coggins_pdf_enough');
delete from horsegpt.system_settings where key in ('coggins_pdf_pages', 'coggins_pdf_letters', 'coggins_pdf_enough');
create or replace function horsegpt.records_fact_disputes() returns trigger language plpgsql security definer set search_path to '' as $$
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
end $$;
