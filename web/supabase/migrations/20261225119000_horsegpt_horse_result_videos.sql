-- Which result a ride video shows. The videos stay where they are (training_logs); this only ties one to a result on the same horse.
-- Undo: web/supabase/undo/UNDO_20261225119000_horsegpt_horse_result_videos.sql
create table if not exists horsegpt.horse_result_videos (
  id uuid primary key default gen_random_uuid(),
  training_log_id uuid not null unique references horsegpt.training_logs (id) on delete cascade,
  result_id uuid not null references horsegpt.results (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  tied_by uuid references auth.users (id) on delete set null,
  tied_at timestamptz not null default now()
);
create index if not exists idx_horse_result_videos_animal on horsegpt.horse_result_videos (animal_id);
create index if not exists idx_horse_result_videos_result on horsegpt.horse_result_videos (result_id);
create index if not exists idx_horse_result_videos_by on horsegpt.horse_result_videos (tied_by);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('horse_videos_first', '12'::jsonb, false, true, 'How many of a horse''s videos show before "Show more".', 'integer', 1, 200, null, false, 'Horse videos shown first', 'Horses', 'videos')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'my-horses', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'horse_videos_first'
on conflict (key) do nothing;

-- Ties a video to a result, or unties it when no result is named. The rider or someone who can edit the horse does it, and the video and result must be the same horse's.
create or replace function horsegpt.horse_video_tie(p_log uuid, p_result uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_animal uuid;
begin
  select l.animal_id into v_animal from horsegpt.training_logs l
   where l.id = p_log and l.video_path is not null and l.animal_id is not null
     and ((l.rider_id = v_me and horsegpt.can_see_horse(l.animal_id, 'training')) or horsegpt.can_edit_animal(l.animal_id));
  if v_me is null or v_animal is null then raise exception 'Only the rider or someone who can edit the horse can do this' using errcode = '42501'; end if;
  if p_result is null then delete from horsegpt.horse_result_videos v where v.training_log_id = p_log; return; end if;
  if not exists (select 1 from horsegpt.results r where r.id = p_result and r.animal_id = v_animal) then raise exception 'HG_OTHER_HORSE' using errcode = '22023'; end if;
  insert into horsegpt.horse_result_videos as v (training_log_id, result_id, animal_id, tied_by) values (p_log, p_result, v_animal, v_me)
  on conflict (training_log_id) do update set result_id = excluded.result_id, animal_id = excluded.animal_id, tied_by = excluded.tied_by, tied_at = now();
end $$;
revoke all on function horsegpt.horse_video_tie(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_video_tie(uuid, uuid) to authenticated;

alter table horsegpt.horse_result_videos enable row level security;
alter table horsegpt.horse_result_videos force row level security;
-- Seen only by someone who may already watch the video: the training log's own rule decides.
create policy horse_result_videos_select on horsegpt.horse_result_videos for select to authenticated using (exists (select 1 from horsegpt.training_logs l where l.id = training_log_id));
revoke all on horsegpt.horse_result_videos from public, anon, authenticated;
grant select on horsegpt.horse_result_videos to authenticated;
grant select, insert, update, delete on horsegpt.horse_result_videos to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_result_videos', 'id', '{id}', 'document_artifact', 'horse_result_video', null, null, 'tied_by', 'created_by', true, false, 'A ride video tied to a result')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_result_videos__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A video of a run is about a horse', 'horse_result_videos', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_result_videos_node after insert or delete or update of animal_id, tied_by on horsegpt.horse_result_videos for each row execute function core.sync_node_trigger();

-- A video kept on YouTube or Vimeo: only its link is saved, on the horse. Seen by anyone who may open the horse, like its photos.
create table if not exists horsegpt.horse_video_links (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  provider text not null check (provider in ('youtube', 'vimeo')),
  video_key text not null check (video_key ~ '^[A-Za-z0-9_-]{6,12}$'),
  what text not null check (char_length(btrim(what)) between 1 and 200),
  filmed_on date not null,
  result_id uuid references horsegpt.results (id) on delete set null,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (animal_id, provider, video_key)
);
create index if not exists idx_horse_video_links_result on horsegpt.horse_video_links (result_id);
create index if not exists idx_horse_video_links_by on horsegpt.horse_video_links (added_by);

create or replace function horsegpt.guard_horse_video_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.animal_id is distinct from old.animal_id and coalesce(current_setting('horsegpt.merging', true), '') <> 'on' then
    raise exception 'HG_NOT_ALLOWED: a link stays with its horse' using errcode = '42501';
  end if;
  if new.result_id is not null and coalesce(current_setting('horsegpt.merging', true), '') <> 'on'
     and not exists (select 1 from horsegpt.results r where r.id = new.result_id and r.animal_id = new.animal_id) then
    raise exception 'HG_OTHER_HORSE' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function horsegpt.guard_horse_video_link() from public, anon, authenticated;
create trigger horse_video_links_guard before insert or update on horsegpt.horse_video_links for each row execute function horsegpt.guard_horse_video_link();

alter table horsegpt.horse_video_links enable row level security;
alter table horsegpt.horse_video_links force row level security;
create policy horse_video_links_select on horsegpt.horse_video_links for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy horse_video_links_insert on horsegpt.horse_video_links for insert to authenticated with check (added_by = (select auth.uid()) and horsegpt.is_member() and horsegpt.can_edit_animal(animal_id));
create policy horse_video_links_update on horsegpt.horse_video_links for update to authenticated using (horsegpt.can_edit_animal(animal_id)) with check (horsegpt.can_edit_animal(animal_id));
create policy horse_video_links_delete on horsegpt.horse_video_links for delete to authenticated using (horsegpt.can_edit_animal(animal_id));
revoke all on horsegpt.horse_video_links from public, anon, authenticated;
grant select, delete on horsegpt.horse_video_links to authenticated;
grant insert (animal_id, provider, video_key, what, filmed_on, result_id), update (result_id) on horsegpt.horse_video_links to authenticated;
grant select, insert, update, delete on horsegpt.horse_video_links to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('horse_video_links', 'id', '{id}', 'document_artifact', 'horse_video_link', null, null, 'added_by', 'created_by', true, false, 'A video of a horse kept on another site')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select 'horse_video_links__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, 'A linked video is about a horse', 'horse_video_links', 'id', '{animal_id}', p.to_table
  from core.graph_pathways p where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger horse_video_links_node after insert or delete or update of animal_id, added_by on horsegpt.horse_video_links for each row execute function core.sync_node_trigger();
