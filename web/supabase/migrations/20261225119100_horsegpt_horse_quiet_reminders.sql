-- When a horse is marked died, its open calendar items and waiting reminders stop. If that mark is taken back, the same items open again. Additive.
-- Undo: web/supabase/undo/UNDO_20261225119100_horsegpt_horse_quiet_reminders.sql
-- Left alone: somebody else's private items, and items that are also for another horse.
create table if not exists horsegpt.horse_quiet_events (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  event_id uuid not null unique references horsegpt.calendar_events (id) on delete cascade,
  stopped_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_horse_quiet_events_animal on horsegpt.horse_quiet_events (animal_id);
create index if not exists idx_horse_quiet_events_by on horsegpt.horse_quiet_events (stopped_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_died_stops_reminders', 'true'::jsonb, false, true, 'On: marking a horse died stops its open calendar items and reminders, and taking the mark back opens them again. Off: they stay as they are.', 'boolean', null, null, null, false, 'Stop reminders when a horse died', 'Horses', null),
  ('horse_title_kinds', '"Title or award"'::jsonb, false, true, 'Which kinds of milestone count as a title and show at the top of the horse''s page, with commas between them. Empty shows none.', 'text', null, null, 600, false, 'Milestones shown as titles', 'Horses', null),
  ('horse_titles_shown', '6'::jsonb, false, true, 'How many titles show at the top of a horse''s page. 0 shows none.', 'integer', 0, 50, null, false, 'Titles shown', 'Horses', 'titles'),
  ('horse_page_guide_on', 'true'::jsonb, false, true, 'On: owners and editors see a short list of what is still missing on their horse''s page.', 'boolean', null, null, null, false, 'What''s missing list', 'Horses', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind,
       case s.value_kind when 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) when 'text' then jsonb_build_object('max_length', s.max_length) else '{}'::jsonb end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
 where s.key in ('horse_died_stops_reminders', 'horse_title_kinds', 'horse_titles_shown', 'horse_page_guide_on')
on conflict (key) do nothing;

create or replace function horsegpt.horse_quiet_reminders()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if new.status = 'died' then
    if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'horse_died_stops_reminders'), true) then return null; end if;
    with stopped as (
      update horsegpt.calendar_events e set status = 'cancelled'
       where e.animal_id = new.animal_id and e.status = 'open'
         and (e.repeat_freq <> 'none' or e.starts_at >= now())
         and (e.visibility = 'shared' or e.created_by = v_me)
         and not exists (select 1 from horsegpt.calendar_event_animals x where x.event_id = e.id and x.animal_id <> new.animal_id)
      returning e.id)
    insert into horsegpt.horse_quiet_events (animal_id, event_id, stopped_by) select new.animal_id, s.id, v_me from stopped s on conflict (event_id) do nothing;
    update horsegpt.care_notifications n set status = 'cancelled'
     where n.status in ('pending', 'due') and n.event_id in (select q.event_id from horsegpt.horse_quiet_events q where q.animal_id = new.animal_id);
  elsif tg_op = 'UPDATE' and old.status = 'died' then
    update horsegpt.calendar_events e set status = 'open'
     where e.status = 'cancelled' and e.id in (select q.event_id from horsegpt.horse_quiet_events q where q.animal_id = new.animal_id);
    update horsegpt.care_notifications n set status = 'pending'
     where n.status = 'cancelled' and n.due_at > now() and n.event_id in (select q.event_id from horsegpt.horse_quiet_events q where q.animal_id = new.animal_id);
    delete from horsegpt.horse_quiet_events q where q.animal_id = new.animal_id;
  end if;
  return null;
end $$;
revoke all on function horsegpt.horse_quiet_reminders() from public, anon, authenticated;
create trigger horse_life_quiet after insert or update of status on horsegpt.horse_life for each row execute function horsegpt.horse_quiet_reminders();

alter table horsegpt.horse_quiet_events enable row level security;
alter table horsegpt.horse_quiet_events force row level security;
create policy horse_quiet_events_select on horsegpt.horse_quiet_events for select to authenticated
  using ((select auth.uid()) is not null and exists (select 1 from horsegpt.calendar_events e where e.id = event_id));
revoke all on horsegpt.horse_quiet_events from public, anon, authenticated;
grant select on horsegpt.horse_quiet_events to authenticated;
grant select, insert, update, delete on horsegpt.horse_quiet_events to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_quiet_events', 'id', '{id}', 'document_artifact', 'horse_quiet_event', null, null, 'stopped_by', 'created_by', true, false, 'A calendar item stopped because its horse died')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_quiet_events__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A stopped calendar item is about a horse', 'horse_quiet_events', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_quiet_events_node after insert or delete or update of animal_id, stopped_by on horsegpt.horse_quiet_events for each row execute function core.sync_node_trigger();
