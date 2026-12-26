-- A member checks the lines read from a paper and saves them to one of their horses, all at once or not at all.
-- The reader has stored these lines since 20261223083000; nothing could save them. Additive. Undo: supabase/undo/UNDO_20261224152000_horsegpt_paper_lines.sql

-- How sure the reader has to be before a line is not marked for a look. An Admin setting, at the number the screen was built with.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('paper_line_sure_percent', '90'::jsonb, false, true, 'A line read from a paper is marked for a look when the reader is less sure than this. 0 marks only the lines it could not read.', 'integer', 0, 100, false, 'Paper reader is sure from', 'AI', 'percent')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'core', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'paper_line_sure_percent'
on conflict (key) do nothing;

-- Which lines can be kept on a horse. Owners, riders, results and earnings change from paper to paper, so they are not one fact about the horse.
create or replace function horsegpt.paper_line_is_horse_fact(p_grp text, p_field text)
returns boolean language sql immutable set search_path = '' as $$
  select p_grp in ('horse', 'pedigree', 'care', 'dates') or p_field = 'breeder';
$$;

-- p_answers: [{"id": line, "value": "right words"}] for a fix, [{"id": line, "skip": true}] to leave a line out. Every other line is saved as read.
-- Fills only what is empty on the horse; never changes something already there.
create or replace function horsegpt.upload_lines_save(p_upload uuid, p_animal uuid, p_answers jsonb default '[]'::jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a jsonb; v_line uuid; v_n integer;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me) then
    raise exception 'HG_NOT_OWNER: only the person who added the file saves it' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.animals h where h.id = p_animal and h.owner_id = v_me and h.hidden_at is null) then
    raise exception 'HG_NOT_FOUND: pick one of your own horses' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'HG_BAD_ANSWERS: send a list' using errcode = '22023';
  end if;
  for a in select value from jsonb_array_elements(p_answers) loop
    select f.id into v_line from horsegpt.upload_fields f where f.id = (a ->> 'id')::uuid and f.upload_id = p_upload;
    if v_line is null then raise exception 'HG_NOT_FOUND: that line was not found' using errcode = '22023'; end if;
    perform horsegpt.upload_field_decide(v_line, case when coalesce((a ->> 'skip')::boolean, false) then 'skipped' else 'fixed' end, a ->> 'value');
  end loop;
  update horsegpt.upload_fields f set target_kind = 'animal', target_id = p_animal, match_confidence = 1
   where f.upload_id = p_upload and f.decision <> 'replaced' and horsegpt.paper_line_is_horse_fact(f.grp, f.field);
  v_n := horsegpt.upload_save(p_upload, true);
  update horsegpt.uploads set animal_id = p_animal where id = p_upload and animal_id is distinct from p_animal;
  update horsegpt.animals h
     set breed = coalesce(h.breed, left(p.breed, 60)), color = coalesce(h.color, left(p.color, 40)),
         sex = coalesce(h.sex, case when lower(p.sex) in ('mare', 'stallion', 'gelding', 'filly', 'colt') then lower(p.sex) end),
         foal_year = coalesce(h.foal_year, substring(p.foaled from '(19[5-9]\d|20\d\d)')::integer),
         sire = coalesce(h.sire, left(p.sire, 120)), dam = coalesce(h.dam, left(p.dam, 120))
    from (select max(value) filter (where field = 'horse.breed') breed, max(value) filter (where field = 'horse.color') color,
                 max(value) filter (where field = 'horse.sex') sex, max(value) filter (where field = 'horse.foal_date') foaled,
                 max(value) filter (where field = 'sire') sire, max(value) filter (where field = 'dam') dam
            from horsegpt.facts where upload_id = p_upload and subject_kind = 'animal' and subject_id = p_animal) p
   where h.id = p_animal and not h.registry_locked
     and ((h.breed is null and p.breed is not null) or (h.color is null and p.color is not null) or (h.sex is null and p.sex is not null)
       or (h.foal_year is null and p.foaled is not null) or (h.sire is null and p.sire is not null) or (h.dam is null and p.dam is not null));
  return v_n;
end $$;

revoke all on function horsegpt.paper_line_is_horse_fact(text, text), horsegpt.upload_lines_save(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.upload_lines_save(uuid, uuid, jsonb) to authenticated;
