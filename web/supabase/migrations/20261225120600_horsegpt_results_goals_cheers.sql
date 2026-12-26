-- What the results app still lacked: goals for a season, a cheer on a run, and per follow what to be told, scores hidden until a tap, and a pin.
-- Additive. No saved row changes. Undo: supabase/undo/UNDO_20261225120600_horsegpt_results_goals_cheers.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_goals_max', '10'::jsonb, false, false, 'How many goals one member can set for one season.', 'integer', 1, 50, null, false, 'Goals per season', 'Results', 'goals'),
  ('results_cheers_per_day', '300'::jsonb, false, false, 'How many runs one member can cheer in 24 hours.', 'integer', 1, 5000, null, false, 'Cheers a day', 'Results', 'cheers'),
  ('results_facts_least', '5'::jsonb, false, false, 'How many runs we must hold before Worth knowing says anything about how often a horse or rider gets a check.', 'integer', 3, 100, null, false, 'Runs needed for Worth knowing', 'Results', 'runs'),
  ('results_facts_runs', '10'::jsonb, false, false, 'How many of the latest runs Worth knowing looks at.', 'integer', 3, 100, null, false, 'Latest runs in Worth knowing', 'Results', 'runs'),
  ('results_brief_days', '7'::jsonb, false, false, 'How many days back the summary of everyone you follow looks.', 'integer', 1, 60, null, false, 'Days in the follow summary', 'Results', 'days')
on conflict (key) do nothing;
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('results_fix_notes', to_jsonb('nrha.com = NRHA takes correction requests within eight weeks of the results being posted online, and within two weeks for shows from October to December. Email shows@nrha.com.'::text), false, false,
   'What an association says about fixing its own results, shown on a run from its site. Write the site, an equals sign and the words. Separate two associations with a line of |.', 'text', null, null, 2000, false, 'How each association fixes results', 'Results', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('results_goals_max', 'results_cheers_per_day', 'results_facts_least', 'results_facts_runs', 'results_brief_days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'results_fix_notes'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_goals', true, false, 'Members can set goals for their season.'),
  ('results_cheers', true, false, 'Members can cheer a published run.')
on conflict (key) do nothing;
-- Off until an answer test with a real AI has passed, like the other result lookups.
insert into horsegpt.ai_tool_registry (tool_key, app_id, risk_tier, enabled, always_on, ai_tools, description) values
  ('result_following', 'results-standings', 'read', false, true, '{followed_news,my_goals}', 'What is new with the horses, riders and shows a member follows, and how far along their season goals are')
on conflict (tool_key) do nothing;

create table if not exists horsegpt.result_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  season integer not null check (season between 1900 and 2200),
  counted_by text not null check (counted_by in ('rodeo', 'calendar')),
  kind text not null check (kind in ('runs', 'shows', 'checks', 'wins', 'money')),
  target integer not null check (target between 1 and 100000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, season, counted_by, kind)
);
alter table horsegpt.result_goals enable row level security;
alter table horsegpt.result_goals force row level security;
create policy result_goals_mine on horsegpt.result_goals for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_goals is 'What a member wants to reach in a season. Money is in whole dollars. Only they can read it.';

create table if not exists horsegpt.result_cheers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_key text not null check (run_key ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (user_id, run_key)
);
create index if not exists result_cheers_run_idx on horsegpt.result_cheers (run_key);
alter table horsegpt.result_cheers enable row level security;
alter table horsegpt.result_cheers force row level security;
create policy result_cheers_mine on horsegpt.result_cheers for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_cheers is 'Members who cheered a published run. Others see only how many, never who.';

alter table horsegpt.result_follows add column if not exists tell text not null default 'all' check (tell in ('all', 'paid', 'won'));
alter table horsegpt.result_follows add column if not exists quiet boolean not null default false;
alter table horsegpt.result_follows add column if not exists pinned boolean not null default false;
comment on column horsegpt.result_follows.tell is 'Which runs count as news: every run, the ones that got a check, or the wins.';
comment on column horsegpt.result_follows.quiet is 'The results stay hidden on the Following page until the member taps to see them.';

-- p_target null takes the goal away.
create or replace function horsegpt.result_goal_save(p_season integer, p_by text, p_kind text, p_target integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_target is null then
    delete from horsegpt.result_goals g where g.user_id = v_me and g.season = p_season and g.counted_by = p_by and g.kind = p_kind; return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('result_goals:' || v_me::text, 0));
  if (select count(*) from horsegpt.result_goals g where g.user_id = v_me and g.season = p_season and (g.counted_by, g.kind) is distinct from (p_by, p_kind)) >= horsegpt.setting_int('results_goals_max') then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('results_goals_max') using errcode = '54000';
  end if;
  insert into horsegpt.result_goals (user_id, season, counted_by, kind, target) values (v_me, p_season, p_by, p_kind, p_target)
  on conflict (user_id, season, counted_by, kind) do update set target = excluded.target, updated_at = now();
end $$;

create or replace function horsegpt.result_cheer_save(p_run_key text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not p_on then delete from horsegpt.result_cheers c where c.user_id = v_me and c.run_key = p_run_key; return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('result_cheers:' || v_me::text, 0));
  if (select count(*) from horsegpt.result_cheers c where c.user_id = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('results_cheers_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('results_cheers_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.result_cheers (user_id, run_key) values (v_me, p_run_key) on conflict (user_id, run_key) do nothing;
end $$;

create or replace function horsegpt.result_cheer_counts(p_run_keys text[])
returns table (run_key text, cheers bigint, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.run_key, count(*), bool_or(c.user_id = (select auth.uid()))
    from horsegpt.result_cheers c where horsegpt.is_member() and c.run_key = any (p_run_keys) group by c.run_key;
$$;

-- A choice left null stays as it is.
create or replace function horsegpt.result_follow_choose(p_id uuid, p_tell text, p_quiet boolean, p_pinned boolean)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.result_follows f set tell = coalesce(p_tell, f.tell), quiet = coalesce(p_quiet, f.quiet), pinned = coalesce(p_pinned, f.pinned)
   where f.id = p_id and f.user_id = (select auth.uid());
$$;

-- For the timed job: like svc_result_follow_tell, for the followers who chose p_tell. p_news are the runs that count for them, p_keys everything there is now,
-- so a member who later asks for more isn't told about old runs.
create or replace function horsegpt.svc_result_follow_tell_some(p_kind text, p_src text, p_ref text, p_tell text, p_news text[], p_keys text[], p_link text)
returns integer language plpgsql security definer set search_path = '' as $$
declare f record; v_new integer; v_told integer := 0;
begin
  for f in select r.id, r.user_id, r.name, r.told_keys from horsegpt.result_follows r
            where r.alerts and r.tell = p_tell and r.kind = p_kind and r.src = p_src and r.ref = p_ref for update loop
    select count(*) into v_new from unnest(p_news) k where not (k = any (f.told_keys));
    if v_new > 0 then
      perform horsegpt.notify(f.user_id, 'results_alerts', 'result_follow', f.name || ': ' || v_new || case when v_new = 1 then ' new thing' else ' new things' end,
        'Open it to see what is new.', p_link);
      v_told := v_told + 1;
    end if;
    update horsegpt.result_follows set told_keys = p_keys, looked_at = now() where id = f.id;
  end loop;
  return v_told;
end $$;

revoke all on horsegpt.result_goals, horsegpt.result_cheers from public, anon, authenticated;
grant select on horsegpt.result_goals, horsegpt.result_cheers to authenticated;
grant select, insert, update, delete on horsegpt.result_goals, horsegpt.result_cheers to service_role;
revoke all on function horsegpt.result_goal_save(integer, text, text, integer), horsegpt.result_cheer_save(text, boolean), horsegpt.result_cheer_counts(text[]),
  horsegpt.result_follow_choose(uuid, text, boolean, boolean), horsegpt.svc_result_follow_tell_some(text, text, text, text, text[], text[], text) from public, anon, authenticated;
grant execute on function horsegpt.result_goal_save(integer, text, text, integer), horsegpt.result_cheer_save(text, boolean), horsegpt.result_cheer_counts(text[]),
  horsegpt.result_follow_choose(uuid, text, boolean, boolean) to authenticated;
grant execute on function horsegpt.svc_result_follow_tell_some(text, text, text, text, text[], text[], text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('result_goals', 'id', '{id}', 'entry_run_result', 'result_goal', null, null, 'user_id', 'belongs_to', true, true, 'A goal for a season, made a node when first looked up'),
  ('result_cheers', 'id', '{id}', 'entry_run_result', 'result_cheer', null, null, 'user_id', 'belongs_to', true, true, 'A cheer on a published run, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger result_goals_node after delete on horsegpt.result_goals for each row execute function core.sync_node_trigger();
create trigger result_cheers_node after delete on horsegpt.result_cheers for each row execute function core.sync_node_trigger();
