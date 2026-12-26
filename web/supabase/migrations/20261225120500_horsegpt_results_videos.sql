-- A video on a published run. The video itself is on the member's own post, so who sees it, blocks, reports and hiding are the post's. This table only says which run it shows.
-- Undo: supabase/undo/UNDO_20261225120500_horsegpt_results_videos.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_videos_member', '3'::jsonb, false, false, 'How many videos one member can put on the same run.', 'integer', 1, 20, null, false, 'Videos per member on a run', 'Results', 'videos'),
  ('results_videos_shown', '6'::jsonb, false, false, 'How many videos show on a run''s page, the newest first.', 'integer', 1, 20, null, false, 'Videos shown on a run', 'Results', 'videos')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('results_videos_member', 'results_videos_shown')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_videos', true, false, 'Members can put a video from their own post on a published run.')
on conflict (key) do nothing;

create table if not exists horsegpt.result_videos (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references horsegpt.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  run_key text not null check (run_key ~ '^[0-9a-f]{64}$'),
  run_token text not null check (char_length(run_token) between 1 and 4000 and run_token ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now()
);
create index if not exists result_videos_run_idx on horsegpt.result_videos (run_key, created_at desc);
create index if not exists result_videos_user_idx on horsegpt.result_videos (user_id);
alter table horsegpt.result_videos enable row level security;
alter table horsegpt.result_videos force row level security;
comment on table horsegpt.result_videos is 'Which published run the video on a post shows. Seen by whoever can see the post.';
create policy result_videos_seen on horsegpt.result_videos for select to authenticated using (horsegpt.can_see_post(post_id));

create or replace function horsegpt.result_video_add(p_post uuid, p_run_key text, p_run_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.posts p where p.id = p_post and p.author = v_me and exists (select 1 from unnest(p.media) m where m ~* '\.(mp4|mov|m4v|webm)$')) then
    raise exception 'HG_NOT_YOURS' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('result_videos:' || v_me::text, 0));
  if (select count(*) from horsegpt.result_videos v where v.user_id = v_me and v.run_key = p_run_key and v.post_id <> p_post) >= horsegpt.setting_int('results_videos_member') then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('results_videos_member') using errcode = '54000';
  end if;
  insert into horsegpt.result_videos (post_id, user_id, run_key, run_token) values (p_post, v_me, p_run_key, p_run_token)
  on conflict (post_id) do update set run_key = excluded.run_key, run_token = excluded.run_token returning id into v_id;
  return v_id;
end $$;

-- Takes the video off the run. The post stays.
create or replace function horsegpt.result_video_drop(p_post uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.result_videos v where v.post_id = p_post and v.user_id = (select auth.uid());
$$;

-- Which of these runs have a video the asker can see. Row access decides.
create or replace function horsegpt.result_video_runs(p_run_keys text[])
returns table (run_key text) language sql stable security invoker set search_path = '' as $$
  select distinct v.run_key from horsegpt.result_videos v where v.run_key = any (p_run_keys);
$$;

revoke all on horsegpt.result_videos from public, anon, authenticated;
grant select on horsegpt.result_videos to authenticated;
grant select, insert, update, delete on horsegpt.result_videos to service_role;
revoke all on function horsegpt.result_video_add(uuid, text, text), horsegpt.result_video_drop(uuid), horsegpt.result_video_runs(text[]) from public, anon, authenticated;
grant execute on function horsegpt.result_video_add(uuid, text, text), horsegpt.result_video_drop(uuid), horsegpt.result_video_runs(text[]) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('result_videos', 'id', '{id}', 'entry_run_result', 'result_video', null, null, 'user_id', 'belongs_to', true, true, 'A member''s video on a published run, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger result_videos_node after delete on horsegpt.result_videos for each row execute function core.sync_node_trigger();
