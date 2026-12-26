-- A horse's life story: milestones with a date, a short "about" text, and whether it is active, retired or has died. Additive.
-- Undo: web/supabase/undo/UNDO_20261225111000_horsegpt_horse_life_story.sql
-- Who sees a horse sees its story; who may edit the horse may edit it. The horses table itself is not touched.
create table if not exists horsegpt.horse_milestones (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  happened_on date not null,
  kind text not null check (char_length(btrim(kind)) between 1 and 40),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text check (char_length(note) <= 1000),
  pinned boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_horse_milestones_animal on horsegpt.horse_milestones (animal_id, happened_on desc);
create index if not exists idx_horse_milestones_by on horsegpt.horse_milestones (created_by);

create table if not exists horsegpt.horse_life (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null unique references horsegpt.animals (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'retired', 'died')),
  since date,
  about text check (char_length(about) <= 2000),
  tribute text check (char_length(tribute) <= 2000),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_horse_life_by on horsegpt.horse_life (updated_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_milestones_max', '300'::jsonb, false, true, 'How many milestones one horse can have.', 'integer', 1, 5000, null, false, 'Milestones on one horse', 'Horses', 'milestones'),
  ('horse_milestones_pinned_max', '5'::jsonb, false, true, 'How many milestones can be pinned to the top of a horse''s story.', 'integer', 0, 50, null, false, 'Pinned milestones', 'Horses', 'milestones'),
  ('horse_milestone_kinds', '"Win, Title or award, First show, Started under saddle, Foal, Training, New home, Other"'::jsonb, false, true, 'The kinds a member picks from when adding a milestone, with commas between them.', 'text', null, null, 600, false, 'Kinds of milestone', 'Horses', null),
  ('horse_birthday_days_ahead', '30'::jsonb, false, true, 'How many days before a horse''s birthday it shows on My Horses. 0 turns birthdays off.', 'integer', 0, 365, null, false, 'Birthdays shown ahead', 'Horses', 'days'),
  ('horse_story_rows', '60'::jsonb, false, true, 'How many lines of a horse''s story show before Show more.', 'integer', 5, 500, null, false, 'Story lines shown first', 'Horses', 'lines')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_milestones_max', 'horse_milestones_pinned_max', 'horse_milestone_kinds', 'horse_birthday_days_ahead', 'horse_story_rows')
on conflict (key) do nothing;

-- Keeps the author and the horse as they were first saved, and holds the two limits, one save at a time per horse.
create or replace function horsegpt.horse_milestone_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_most int; v_pins int;
begin
  if tg_op = 'UPDATE' then
    if current_setting('horsegpt.merging', true) is distinct from 'on' then new.animal_id := old.animal_id; end if;
    new.created_by := old.created_by; new.created_at := old.created_at; new.updated_at := now();
  else
    new.created_by := (select auth.uid());
  end if;
  perform pg_advisory_xact_lock(hashtextextended('horse_milestones:' || new.animal_id::text, 0));
  if tg_op = 'INSERT' then
    v_most := horsegpt.setting_int('horse_milestones_max', 300);
    if (select count(*) from horsegpt.horse_milestones m where m.animal_id = new.animal_id) >= v_most then
      raise exception 'HG_MILESTONES_FULL: % milestones a horse', v_most using errcode = '54000';
    end if;
  end if;
  if new.pinned and (tg_op = 'INSERT' or not old.pinned) then
    v_pins := horsegpt.setting_int('horse_milestones_pinned_max', 5);
    if (select count(*) from horsegpt.horse_milestones m where m.animal_id = new.animal_id and m.pinned) >= v_pins then
      raise exception 'HG_PINS_FULL: % pinned milestones a horse', v_pins using errcode = '54000';
    end if;
  end if;
  return new;
end $$;
create trigger horse_milestones_guard before insert or update on horsegpt.horse_milestones for each row execute function horsegpt.horse_milestone_guard();

create or replace function horsegpt.horse_life_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Only putting two copies together moves a story to another horse, and it stays the words of whoever wrote it.
  if tg_op = 'UPDATE' and current_setting('horsegpt.merging', true) = 'on' then return new; end if;
  if tg_op = 'UPDATE' then new.animal_id := old.animal_id; end if;
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end $$;
create trigger horse_life_stamp before insert or update on horsegpt.horse_life for each row execute function horsegpt.horse_life_stamp();
revoke all on function horsegpt.horse_milestone_guard(), horsegpt.horse_life_stamp() from public, anon, authenticated;

alter table horsegpt.horse_milestones enable row level security;
alter table horsegpt.horse_milestones force row level security;
alter table horsegpt.horse_life enable row level security;
alter table horsegpt.horse_life force row level security;
create policy horse_milestones_select on horsegpt.horse_milestones for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_milestones_insert on horsegpt.horse_milestones for insert to authenticated with check (horsegpt.can_edit_animal(animal_id));
create policy horse_milestones_update on horsegpt.horse_milestones for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_milestones_delete on horsegpt.horse_milestones for delete to authenticated using (horsegpt.can_edit_animal(animal_id));
create policy horse_life_select on horsegpt.horse_life for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_life_insert on horsegpt.horse_life for insert to authenticated with check (horsegpt.can_edit_animal(animal_id));
create policy horse_life_update on horsegpt.horse_life for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
revoke all on horsegpt.horse_milestones, horsegpt.horse_life from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.horse_milestones to authenticated, service_role;
grant select, insert, update on horsegpt.horse_life to authenticated;
grant select, insert, update, delete on horsegpt.horse_life to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('horse_milestones', 'id', '{id}', 'post_media_content', 'horse_milestone', null, null, 'created_by', 'created_by', true, false, 'Dated moments in a horse''s life'),
  ('horse_life', 'id', '{id}', 'identity_genetic_record', 'horse_life', null, null, null, 'belongs_to', true, false, 'Whether a horse is active, retired or has died, and its story text')
on conflict (home_table) do nothing;
-- Both link to their horse on the graph, the way horse photos already do.
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__about', p.source_app, p.source_event, t.node, p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', '{animal_id}', p.to_table
  from core.graph_pathways p
  cross join (values ('horse_milestones', 'post_media_content', 'A milestone is about a horse'), ('horse_life', 'identity_genetic_record', 'A life story is about a horse')) t (name, node, words)
 where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_milestones_node after insert or delete or update of animal_id, created_by on horsegpt.horse_milestones for each row execute function core.sync_node_trigger();
create trigger horse_life_node after insert or delete or update of animal_id on horsegpt.horse_life for each row execute function core.sync_node_trigger();
