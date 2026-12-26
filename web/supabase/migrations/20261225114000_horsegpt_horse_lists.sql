-- A member's own ways of finding horses: stars kept on the account, named groups, and saved searches. Additive.
-- Undo: web/supabase/undo/UNDO_20261225114000_horsegpt_horse_lists.sql
-- Only the member who made a list sees it. A horse goes on a list only while that member may see the horse.
create table if not exists horsegpt.horse_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('stars', 'group', 'search')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  find text check (char_length(find) <= 80),
  created_at timestamptz not null default now(),
  check ((kind = 'search') = (find is not null))
);
create unique index if not exists horse_lists_one_stars on horsegpt.horse_lists (user_id) where kind = 'stars';
create unique index if not exists horse_lists_one_name on horsegpt.horse_lists (user_id, kind, lower(name));

create table if not exists horsegpt.horse_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references horsegpt.horse_lists (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (list_id, animal_id)
);
create index if not exists idx_horse_list_items_animal on horsegpt.horse_list_items (animal_id);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_groups_max', '50'::jsonb, false, true, 'How many groups of horses one member can make.', 'integer', 1, 1000, null, false, 'Groups of horses', 'Horses', 'groups'),
  ('horse_searches_max', '50'::jsonb, false, true, 'How many horse searches one member can save.', 'integer', 1, 1000, null, false, 'Saved horse searches', 'Horses', 'searches'),
  ('horse_bulk_add_max', '50'::jsonb, false, true, 'How many horses a member can add in one go. The daily limit on new horses still counts.', 'integer', 1, 500, null, false, 'Horses added at once', 'Horses', 'horses'),
  ('horse_search_on', 'true'::jsonb, false, true, 'On: members can search the horse registry from the Horses page. Off: the search box is hidden and searching finds nothing.', 'boolean', null, null, null, false, 'Horse registry search', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_groups_max', 'horse_searches_max', 'horse_bulk_add_max', 'horse_search_on')
on conflict (key) do nothing;

-- Holds the two limits, one save at a time per member, and keeps a list with the member who made it.
create or replace function horsegpt.horse_list_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_most int;
begin
  if tg_op = 'UPDATE' then new.user_id := old.user_id; new.kind := old.kind; return new; end if;
  if new.kind = 'stars' then return new; end if;
  v_most := case new.kind when 'group' then horsegpt.setting_int('horse_groups_max', 50) else horsegpt.setting_int('horse_searches_max', 50) end;
  perform pg_advisory_xact_lock(hashtextextended('horse_lists:' || new.user_id::text, 0));
  if (select count(*) from horsegpt.horse_lists l where l.user_id = new.user_id and l.kind = new.kind) >= v_most then
    raise exception 'HG_LIMIT: %', v_most using errcode = '54000';
  end if;
  return new;
end $$;
create trigger horse_lists_guard before insert or update on horsegpt.horse_lists for each row execute function horsegpt.horse_list_guard();
revoke all on function horsegpt.horse_list_guard() from public, anon, authenticated;

-- Stars one horse, or takes its star off.
create or replace function horsegpt.horse_star(p_animal uuid, p_on boolean)
returns void language plpgsql set search_path = '' as $$
declare v_list uuid;
begin
  insert into horsegpt.horse_lists (kind, name) values ('stars', 'Starred') on conflict do nothing;
  select l.id into v_list from horsegpt.horse_lists l where l.user_id = (select auth.uid()) and l.kind = 'stars';
  if p_on then insert into horsegpt.horse_list_items (list_id, animal_id) values (v_list, p_animal) on conflict do nothing;
  else delete from horsegpt.horse_list_items i where i.list_id = v_list and i.animal_id = p_animal;
  end if;
end $$;
revoke all on function horsegpt.horse_star(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.horse_star(uuid, boolean) to authenticated;

alter table horsegpt.horse_lists enable row level security;
alter table horsegpt.horse_lists force row level security;
alter table horsegpt.horse_list_items enable row level security;
alter table horsegpt.horse_list_items force row level security;
create policy horse_lists_own on horsegpt.horse_lists for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy horse_list_items_select on horsegpt.horse_list_items for select to authenticated using (exists (select 1 from horsegpt.horse_lists l where l.id = list_id));
create policy horse_list_items_insert on horsegpt.horse_list_items for insert to authenticated
  with check (exists (select 1 from horsegpt.horse_lists l where l.id = list_id and l.kind <> 'search') and horsegpt.can_view_animal(animal_id));
create policy horse_list_items_delete on horsegpt.horse_list_items for delete to authenticated using (exists (select 1 from horsegpt.horse_lists l where l.id = list_id));
revoke all on horsegpt.horse_lists, horsegpt.horse_list_items from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.horse_lists to authenticated, service_role;
grant select, insert, delete on horsegpt.horse_list_items to authenticated;
grant select, insert, update, delete on horsegpt.horse_list_items to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_lists', 'id', '{id}', 'document_artifact', 'horse_list', null, null, 'user_id', 'created_by', true, false, 'A member''s stars, group or saved search')
on conflict (home_table) do nothing;
create trigger horse_lists_node after insert or delete or update of user_id on horsegpt.horse_lists for each row execute function core.sync_node_trigger();

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_list_items', 'id', '{id}', 'document_artifact', 'horse_list_item', null, null, null, 'created_by', true, false, 'A horse on a member''s list')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_list_items__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A list line is about a horse', 'horse_list_items', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_list_items_node after insert or delete or update of animal_id on horsegpt.horse_list_items for each row execute function core.sync_node_trigger();
