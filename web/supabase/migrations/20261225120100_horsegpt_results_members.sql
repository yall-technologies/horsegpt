-- What members add around published results: my own notes on a run (which horse, what it cost), a yes or no on whether a result is right,
-- horses and riders to follow, a favorite run of a show, the daily question, and one saved standing list a day. No published result changes.
-- Additive. Undo: supabase/undo/UNDO_20261225120100_horsegpt_results_members.sql
-- A published run has no row here, so it is known by run_key: the fingerprint of its source, show, rider, horse, class, round and time.

create table if not exists horsegpt.result_marks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_key text not null check (run_key ~ '^[0-9a-f]{64}$'),
  event_date date,
  label text not null check (char_length(label) between 1 and 200),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  entry_fee_cents integer check (entry_fee_cents between 0 and 100000000),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, run_key)
);
create index if not exists result_marks_animal_idx on horsegpt.result_marks (animal_id) where animal_id is not null;
alter table horsegpt.result_marks enable row level security;
alter table horsegpt.result_marks force row level security;
create policy result_marks_mine on horsegpt.result_marks for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_marks is 'A member''s own notes on a published run: their horse, the entry fee, a note. Only they can read them.';

create table if not exists horsegpt.result_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_key text not null check (run_key ~ '^[0-9a-f]{64}$'),
  says text not null check (says in ('right', 'wrong')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, run_key)
);
create index if not exists result_votes_run_idx on horsegpt.result_votes (run_key, says);
alter table horsegpt.result_votes enable row level security;
alter table horsegpt.result_votes force row level security;
create policy result_votes_mine on horsegpt.result_votes for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_votes is 'Members who say a published run is right or wrong. Others see only how many, never who.';

create table if not exists horsegpt.result_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event_key text not null check (event_key ~ '^(equine|barrel|prca):.{1,120}$'),
  run_key text not null check (run_key ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  unique (user_id, event_key)
);
create index if not exists result_favorites_event_idx on horsegpt.result_favorites (event_key, run_key);
alter table horsegpt.result_favorites enable row level security;
alter table horsegpt.result_favorites force row level security;
create policy result_favorites_mine on horsegpt.result_favorites for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_favorites is 'Run of the show: one favorite per member and show. Others see only how many.';

create table if not exists horsegpt.result_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('horse', 'rider', 'event', 'venue', 'producer', 'town', 'sire', 'board')),
  src text not null check (src in ('equine', 'barrel', 'prca', 'any')) /* any: an arena, producer, town, sire or board goes across sources */,
  ref text not null check (char_length(ref) between 1 and 120),
  name text not null check (char_length(name) between 1 and 120),
  alerts boolean not null default true,
  seen_keys text[] not null default '{}' check (cardinality(seen_keys) <= 200),
  told_keys text[] not null default '{}' check (cardinality(told_keys) <= 200),
  looked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind, src, ref)
);
create index if not exists result_follows_target_idx on horsegpt.result_follows (kind, src, ref) where alerts;
alter table horsegpt.result_follows enable row level security;
alter table horsegpt.result_follows force row level security;
create policy result_follows_mine on horsegpt.result_follows for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_follows is 'Horses and riders of the published results a member follows, and which of their runs the member has seen.';

create table if not exists horsegpt.result_guesses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asked_on date not null,
  choice smallint not null check (choice between 0 and 9),
  was_right boolean not null,
  created_at timestamptz not null default now(),
  unique (user_id, asked_on)
);
alter table horsegpt.result_guesses enable row level security;
alter table horsegpt.result_guesses force row level security;
create policy result_guesses_mine on horsegpt.result_guesses for select to authenticated using (user_id = (select auth.uid()));
comment on table horsegpt.result_guesses is 'A member''s answer to the question of the day. For fun and a streak, no prize.';

create table if not exists horsegpt.result_questions (
  id uuid primary key default gen_random_uuid(),
  asked_on date not null unique,
  question jsonb not null check (jsonb_typeof(question) = 'object'),
  answer smallint not null check (answer between 0 and 9),
  created_at timestamptz not null default now()
);
alter table horsegpt.result_questions enable row level security;
alter table horsegpt.result_questions force row level security;
comment on table horsegpt.result_questions is 'The question of the day and its answer. Only the server reads it, so nobody can look the answer up.';

create table if not exists horsegpt.standing_days (
  id uuid primary key default gen_random_uuid(),
  board text not null check (char_length(board) between 1 and 60),
  season integer not null check (season between 1900 and 2200),
  taken_on date not null,
  ranks jsonb not null check (jsonb_typeof(ranks) = 'object'),
  unique (board, season, taken_on)
);
alter table horsegpt.standing_days enable row level security;
alter table horsegpt.standing_days force row level security;
comment on table horsegpt.standing_days is 'Who stood where on a standings board on a day, so the board can show who moved up or down. Public facts, one row a day.';

revoke all on horsegpt.result_marks, horsegpt.result_votes, horsegpt.result_favorites, horsegpt.result_follows, horsegpt.result_guesses,
  horsegpt.result_questions, horsegpt.standing_days from public, anon, authenticated;
grant select on horsegpt.result_marks, horsegpt.result_votes, horsegpt.result_favorites, horsegpt.result_follows, horsegpt.result_guesses to authenticated;
grant select, insert, update, delete on horsegpt.result_marks, horsegpt.result_votes, horsegpt.result_favorites, horsegpt.result_follows, horsegpt.result_guesses,
  horsegpt.result_questions, horsegpt.standing_days to service_role;

-- Writes go through these, so the Admin limits always hold.
create or replace function horsegpt.result_mark_save(p_run_key text, p_label text, p_event_date date, p_animal uuid, p_fee_cents integer, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_animal is not null and not horsegpt.can_edit_animal(p_animal) then raise exception 'HG_NOT_YOURS: pick one of your horses' using errcode = '42501'; end if;
  if p_animal is null and p_fee_cents is null and nullif(btrim(coalesce(p_note, '')), '') is null then
    delete from horsegpt.result_marks m where m.user_id = v_me and m.run_key = p_run_key;
    return;
  end if;
  if (select count(*) from horsegpt.result_marks m where m.user_id = v_me and m.updated_at > now() - interval '1 day' and m.run_key <> p_run_key)
     >= horsegpt.setting_int('result_marks_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('result_marks_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.result_marks (user_id, run_key, label, event_date, animal_id, entry_fee_cents, note)
  values (v_me, p_run_key, left(p_label, 200), p_event_date, p_animal, p_fee_cents, nullif(btrim(coalesce(p_note, '')), ''))
  on conflict (user_id, run_key) do update set animal_id = excluded.animal_id, entry_fee_cents = excluded.entry_fee_cents, note = excluded.note,
    label = excluded.label, event_date = excluded.event_date, updated_at = now();
end $$;

-- p_says null takes the vote back.
create or replace function horsegpt.result_vote_save(p_run_key text, p_says text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_says is null then delete from horsegpt.result_votes v where v.user_id = v_me and v.run_key = p_run_key; return; end if;
  if (select count(*) from horsegpt.result_votes v where v.user_id = v_me and v.updated_at > now() - interval '1 day') >= horsegpt.setting_int('result_votes_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('result_votes_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.result_votes (user_id, run_key, says) values (v_me, p_run_key, p_says)
  on conflict (user_id, run_key) do update set says = excluded.says, updated_at = now();
end $$;

create or replace function horsegpt.result_vote_counts(p_run_keys text[])
returns table (run_key text, said_right bigint, said_wrong bigint, mine text)
language sql stable security definer set search_path = '' as $$
  select v.run_key, count(*) filter (where v.says = 'right'), count(*) filter (where v.says = 'wrong'), max(v.says) filter (where v.user_id = (select auth.uid()))
    from horsegpt.result_votes v where horsegpt.is_member() and v.run_key = any (p_run_keys) group by v.run_key;
$$;

create or replace function horsegpt.result_favorite_save(p_event_key text, p_run_key text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_run_key is null then delete from horsegpt.result_favorites f where f.user_id = v_me and f.event_key = p_event_key; return; end if;
  insert into horsegpt.result_favorites (user_id, event_key, run_key) values (v_me, p_event_key, p_run_key)
  on conflict (user_id, event_key) do update set run_key = excluded.run_key, created_at = now();
end $$;

create or replace function horsegpt.result_favorite_counts(p_event_key text)
returns table (run_key text, votes bigint, mine boolean)
language sql stable security definer set search_path = '' as $$
  select f.run_key, count(*), bool_or(f.user_id = (select auth.uid()))
    from horsegpt.result_favorites f where horsegpt.is_member() and f.event_key = p_event_key group by f.run_key order by 2 desc, 1;
$$;

create or replace function horsegpt.result_follow_save(p_kind text, p_src text, p_ref text, p_name text, p_keys text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('result_follows:' || v_me::text, 0));
  if (select count(*) from horsegpt.result_follows f where f.user_id = v_me) >= horsegpt.setting_int('result_follows_max') then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('result_follows_max') using errcode = '54000';
  end if;
  insert into horsegpt.result_follows (user_id, kind, src, ref, name, seen_keys, told_keys) values (v_me, p_kind, p_src, p_ref, left(p_name, 120), p_keys, p_keys)
  on conflict (user_id, kind, src, ref) do nothing;
end $$;

create or replace function horsegpt.result_follow_drop(p_kind text, p_src text, p_ref text)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.result_follows f where f.user_id = (select auth.uid()) and f.kind = p_kind and f.src = p_src and f.ref = p_ref;
$$;

-- p_keys: the runs the member has now seen. p_alerts null leaves the bell as it is.
create or replace function horsegpt.result_follow_update(p_id uuid, p_keys text[], p_alerts boolean)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.result_follows f set seen_keys = coalesce(p_keys, f.seen_keys), told_keys = coalesce(p_keys, f.told_keys), alerts = coalesce(p_alerts, f.alerts)
   where f.id = p_id and f.user_id = (select auth.uid());
$$;

-- For the timed job: every member who follows this with alerts on and wasn't told about these yet gets one notice.
create or replace function horsegpt.svc_result_follow_tell(p_kind text, p_src text, p_ref text, p_keys text[], p_link text)
returns integer language plpgsql security definer set search_path = '' as $$
declare f record; v_new integer; v_told integer := 0;
begin
  for f in select r.id, r.user_id, r.name, r.told_keys from horsegpt.result_follows r
            where r.alerts and r.kind = p_kind and r.src = p_src and r.ref = p_ref for update loop
    select count(*) into v_new from unnest(p_keys) k where not (k = any (f.told_keys));
    if v_new > 0 then
      perform horsegpt.notify(f.user_id, 'results_alerts', 'result_follow', f.name || ': ' || v_new || case when v_new = 1 then ' new thing' else ' new things' end,
        'Open it to see what is new.', p_link);
      v_told := v_told + 1;
    end if;
    update horsegpt.result_follows set told_keys = p_keys, looked_at = now() where id = f.id;
  end loop;
  return v_told;
end $$;

-- The next followed things to look at: the ones looked at longest ago first.
create or replace function horsegpt.svc_result_follow_due(p_limit integer)
returns table (kind text, src text, ref text) language sql stable security definer set search_path = '' as $$
  select f.kind, f.src, f.ref from horsegpt.result_follows f where f.alerts group by f.kind, f.src, f.ref
   order by min(coalesce(f.looked_at, '-infinity'::timestamptz)), min(f.created_at) limit p_limit;
$$;

-- A right answer keeps the streak. The server checks the answer; the member never sees it before answering.
create or replace function horsegpt.svc_result_guess(p_user uuid, p_day date, p_choice integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_right boolean;
begin
  select q.answer = p_choice into v_right from horsegpt.result_questions q where q.asked_on = p_day;
  if v_right is null then raise exception 'HG_NOT_FOUND: no question that day' using errcode = '22023'; end if;
  insert into horsegpt.result_guesses (user_id, asked_on, choice, was_right) values (p_user, p_day, p_choice, v_right) on conflict (user_id, asked_on) do nothing;
  return (select g.was_right from horsegpt.result_guesses g where g.user_id = p_user and g.asked_on = p_day);
end $$;

revoke all on function horsegpt.result_mark_save(text, text, date, uuid, integer, text), horsegpt.result_vote_save(text, text), horsegpt.result_vote_counts(text[]),
  horsegpt.result_favorite_save(text, text), horsegpt.result_favorite_counts(text), horsegpt.result_follow_save(text, text, text, text, text[]),
  horsegpt.result_follow_drop(text, text, text), horsegpt.result_follow_update(uuid, text[], boolean), horsegpt.svc_result_follow_tell(text, text, text, text[], text),
  horsegpt.svc_result_follow_due(integer), horsegpt.svc_result_guess(uuid, date, integer) from public, anon, authenticated;
grant execute on function horsegpt.result_mark_save(text, text, date, uuid, integer, text), horsegpt.result_vote_save(text, text), horsegpt.result_vote_counts(text[]),
  horsegpt.result_favorite_save(text, text), horsegpt.result_favorite_counts(text), horsegpt.result_follow_save(text, text, text, text, text[]),
  horsegpt.result_follow_drop(text, text, text), horsegpt.result_follow_update(uuid, text[], boolean) to authenticated;
grant execute on function horsegpt.svc_result_follow_tell(text, text, text, text[], text), horsegpt.svc_result_follow_due(integer),
  horsegpt.svc_result_guess(uuid, date, integer) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('result_marks', 'id', '{id}', 'entry_run_result', 'result_mark', null, null, 'user_id', 'belongs_to', true, true, 'A member''s own notes on a published run, made a node when first looked up'),
  ('result_votes', 'id', '{id}', 'entry_run_result', 'result_vote', null, null, 'user_id', 'belongs_to', true, true, 'Right or wrong on a published run, made a node when first looked up'),
  ('result_favorites', 'id', '{id}', 'entry_run_result', 'result_favorite', null, null, 'user_id', 'belongs_to', true, true, 'Run of the show, made a node when first looked up'),
  ('result_follows', 'id', '{id}', 'entry_run_result', 'result_follow', null, null, 'user_id', 'belongs_to', true, true, 'Followed horses, riders, shows, places, sires and boards, made a node when first looked up'),
  ('result_guesses', 'id', '{id}', 'entry_run_result', 'result_guess', null, null, 'user_id', 'belongs_to', true, true, 'Answers to the question of the day, made a node when first looked up'),
  ('result_questions', 'id', '{id}', 'document_artifact', 'result_question', null, null, null, 'belongs_to', true, true, 'The question of the day, made a node when first looked up'),
  ('standing_days', 'id', '{id}', 'document_artifact', 'standing_day', null, null, null, 'belongs_to', true, true, 'A standings board on one day, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger result_marks_node after delete on horsegpt.result_marks for each row execute function core.sync_node_trigger();
create trigger result_votes_node after delete on horsegpt.result_votes for each row execute function core.sync_node_trigger();
create trigger result_favorites_node after delete on horsegpt.result_favorites for each row execute function core.sync_node_trigger();
create trigger result_follows_node after delete on horsegpt.result_follows for each row execute function core.sync_node_trigger();
create trigger result_guesses_node after delete on horsegpt.result_guesses for each row execute function core.sync_node_trigger();
create trigger result_questions_node after delete on horsegpt.result_questions for each row execute function core.sync_node_trigger();
create trigger standing_days_node after delete on horsegpt.standing_days for each row execute function core.sync_node_trigger();
