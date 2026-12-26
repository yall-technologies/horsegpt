-- How much of a Coggins PDF is read moves from the code to Admin settings, at the same numbers. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226090000_horsegpt_coggins_pdf_limits.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('coggins_pdf_pages', '4'::jsonb, false, false, 'How many pages of a Coggins PDF are read for the AI. More pages cost more AI reading.', 'integer', 1, 50, null, false, 'Pages read of a Coggins PDF', 'Uploads', 'pages'),
  ('coggins_pdf_letters', '20000'::jsonb, false, false, 'How many letters of a Coggins PDF go to the AI. More letters cost more AI reading.', 'integer', 1000, 200000, null, false, 'Letters read of a Coggins PDF', 'Uploads', 'letters'),
  ('coggins_pdf_enough', '120'::jsonb, false, false, 'When the quick read of a Coggins PDF finds at least this many letters, the slower full read is skipped.', 'integer', 1, 5000, null, false, 'Letters that make the quick read enough', 'Uploads', 'letters')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'uploads-documents', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('coggins_pdf_pages', 'coggins_pdf_letters', 'coggins_pdf_enough')
on conflict (key) do nothing;

-- A lab test belongs to its own paper: next year's Coggins has another date and number, and that is no disagreement
-- about the horse. So the test lines (care.*) are left out of the check for facts that disagree.
create or replace function horsegpt.records_fact_disputes() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.field like 'care.%' then return null; end if;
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
