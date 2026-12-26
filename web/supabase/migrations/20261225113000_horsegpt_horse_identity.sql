-- What proves a horse is that horse: its height, ID photos by side with marks on them, and finding a horse by its chip. Additive.
-- Undo: web/supabase/undo/UNDO_20261225113000_horsegpt_horse_identity.sql
-- Who sees a horse sees these; who may edit the horse may edit them. The horses table itself is not touched.
create table if not exists horsegpt.horse_heights (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  inches numeric(4, 1) not null check (inches > 0 and inches < 120),
  measured_on date not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (animal_id, measured_on)
);
create index if not exists idx_horse_heights_by on horsegpt.horse_heights (created_by);

create table if not exists horsegpt.horse_id_photos (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  side text not null check (side in ('left', 'right', 'face', 'front', 'back')),
  photo_id uuid not null references horsegpt.animal_photos (id) on delete cascade,
  marks jsonb not null default '[]'::jsonb check (jsonb_typeof(marks) = 'array' and pg_column_size(marks) <= 20000),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (animal_id, side)
);
create index if not exists idx_horse_id_photos_photo on horsegpt.horse_id_photos (photo_id);
create index if not exists idx_horse_id_photos_by on horsegpt.horse_id_photos (updated_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_id_marks_max', '30'::jsonb, false, true, 'How many marks (scars, brands, whorls) one ID photo can have.', 'integer', 1, 100, null, false, 'Marks on one ID photo', 'Horses', 'marks'),
  ('horse_mark_kinds', '"White marking, Scar, Brand, Whorl, Tattoo, Lump or dent, Other"'::jsonb, false, true, 'The kinds of mark a member picks from on an ID photo, with commas between them.', 'text', null, null, 600, false, 'Kinds of mark', 'Horses', null),
  ('horse_colors', '"Bay, Black, Blue roan, Bay roan, Brown, Buckskin, Chestnut, Cremello, Dun, Gray, Grullo, Palomino, Perlino, Pinto, Red dun, Red roan, Sorrel, White"'::jsonb, false, true, 'The colors offered while typing a horse''s color, with commas between them. Members can still type any color.', 'text', null, null, 1000, false, 'Horse colors offered', 'Horses', null),
  ('horse_paper_soon_days', '30'::jsonb, false, true, 'How many days before a Coggins or health certificate runs out it shows as expiring soon.', 'integer', 0, 365, null, false, 'Papers expiring soon', 'Horses', 'days'),
  ('horse_chip_lookups_per_day', '20'::jsonb, false, true, 'How many microchip numbers one member can look up in 24 hours.', 'integer', 1, 1000, null, false, 'Chip lookups a day', 'Horses', 'lookups')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_id_marks_max', 'horse_mark_kinds', 'horse_colors', 'horse_paper_soon_days', 'horse_chip_lookups_per_day')
on conflict (key) do nothing;

-- The photo must be one of this horse's own, and the number of marks stays under Admin's limit.
create or replace function horsegpt.horse_id_photo_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_most int := horsegpt.setting_int('horse_id_marks_max', 30);
begin
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.side := old.side;
  end if;
  if not exists (select 1 from horsegpt.animal_photos p where p.id = new.photo_id and p.animal_id = new.animal_id) then
    raise exception 'HG_NOT_FOUND: that photo is not on this horse' using errcode = '22023';
  end if;
  if jsonb_array_length(new.marks) > v_most then raise exception 'HG_LIMIT: % marks on a photo', v_most using errcode = '54000'; end if;
  new.updated_by := (select auth.uid()); new.updated_at := now();
  return new;
end $$;
create trigger horse_id_photos_guard before insert or update on horsegpt.horse_id_photos for each row execute function horsegpt.horse_id_photo_guard();
revoke all on function horsegpt.horse_id_photo_guard() from public, anon, authenticated;

-- A member who scanned a chip gets that horse's tag page, only when its owner has a tag switched on. The whole number must match.
create or replace function horsegpt.horse_by_chip(p_number text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_want text := upper(regexp_replace(coalesce(p_number, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not horsegpt.is_member() then raise exception 'Members only' using errcode = '42501'; end if;
  if not horsegpt_lockbox.rate_ok('horse_by_chip', v_me::text, horsegpt.setting_int('horse_chip_lookups_per_day', 20), interval '1 day') then
    raise exception 'HG_LIMIT: no more chip lookups today' using errcode = '54000';
  end if;
  return (select t.token from horsegpt_lockbox.animal_identifiers i join horsegpt.horse_tags t on t.animal_id = i.animal_id join horsegpt.animals a on a.id = i.animal_id
           where i.kind = 'microchip' and i.value_norm = v_want and v_want <> '' and t.is_on and a.hidden_at is null and horsegpt.horse_switch('horse_tags_on')
           order by exists (select 1 from horsegpt.horse_alerts x where x.animal_id = a.id and x.found_at is null) desc, t.updated_at desc limit 1);
end $$;
revoke all on function horsegpt.horse_by_chip(text) from public, anon, authenticated;
grant execute on function horsegpt.horse_by_chip(text) to authenticated;

alter table horsegpt.horse_heights enable row level security;
alter table horsegpt.horse_heights force row level security;
alter table horsegpt.horse_id_photos enable row level security;
alter table horsegpt.horse_id_photos force row level security;
create policy horse_heights_select on horsegpt.horse_heights for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_heights_insert on horsegpt.horse_heights for insert to authenticated with check (horsegpt.can_edit_animal(animal_id));
create policy horse_heights_update on horsegpt.horse_heights for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_heights_delete on horsegpt.horse_heights for delete to authenticated using (horsegpt.can_edit_animal(animal_id));
create policy horse_id_photos_select on horsegpt.horse_id_photos for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_id_photos_insert on horsegpt.horse_id_photos for insert to authenticated with check (horsegpt.can_edit_animal(animal_id));
create policy horse_id_photos_update on horsegpt.horse_id_photos for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_id_photos_delete on horsegpt.horse_id_photos for delete to authenticated using (horsegpt.can_edit_animal(animal_id));
revoke all on horsegpt.horse_heights, horsegpt.horse_id_photos from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.horse_heights, horsegpt.horse_id_photos to authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('horse_heights', 'id', '{id}', 'identity_genetic_record', 'horse_height', null, null, 'created_by', 'created_by', true, false, 'A horse''s height on a day'),
  ('horse_id_photos', 'id', '{id}', 'identity_genetic_record', 'horse_id_photo', null, null, null, 'belongs_to', true, false, 'A horse''s ID photo of one side, with its marks')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__about', p.source_app, p.source_event, t.node, p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', '{animal_id}', p.to_table
  from core.graph_pathways p
  cross join (values ('horse_heights', 'identity_genetic_record', 'A height is about a horse'), ('horse_id_photos', 'identity_genetic_record', 'An ID photo is about a horse')) t (name, node, words)
 where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_heights_node after insert or delete or update of animal_id, created_by on horsegpt.horse_heights for each row execute function core.sync_node_trigger();
create trigger horse_id_photos_node after insert or delete or update of animal_id on horsegpt.horse_id_photos for each row execute function core.sync_node_trigger();
