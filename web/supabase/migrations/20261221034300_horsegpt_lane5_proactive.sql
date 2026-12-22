-- Lane 5: proactive paid convenience engine. Additive on Day-1 proactive tables.
-- Undo: supabase/undo/UNDO_20261221034300_horsegpt_lane5_proactive.sql

alter table horsegpt.proactive_triggers add column if not exists watch_kind text not null default 'care_due';
alter table horsegpt.proactive_nudges add column if not exists href text;
alter table horsegpt.proactive_nudges add column if not exists card_title text;
alter table horsegpt.proactive_nudges add column if not exists channel text not null default 'daysheet';

insert into horsegpt.proactive_triggers (slug, label, watch_kind) values
  ('coggins_expiring', 'Coggins coming due', 'coggins'),
  ('showday_closing', 'ShowDay deadline closing', 'showday'),
  ('earnings_win', 'Earnings win', 'earnings'),
  ('tradingpost_match', 'TradingPost match', 'tradingpost'),
  ('stallionrow_match', 'StallionRow match', 'stallionrow'),
  ('haulroute_match', 'HaulRoute match', 'haulroute'),
  ('profile_claimed', 'Profile claimed greeting', 'claim')
on conflict (slug) do nothing;

create table if not exists horsegpt.proactive_opt_in (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique,
  push_on boolean not null default false,
  sms_on boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_proactive_opt_in_user on horsegpt.proactive_opt_in (user_id, status);
alter table horsegpt.proactive_opt_in enable row level security;
alter table horsegpt.proactive_opt_in force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'proactive_opt_in' and policyname = 'proactive_opt_in_own'
  ) then
    create policy proactive_opt_in_own on horsegpt.proactive_opt_in
      for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'proactive_opt_in' and policyname = 'proactive_opt_in_write'
  ) then
    create policy proactive_opt_in_write on horsegpt.proactive_opt_in
      for insert to authenticated with check (user_id = (select auth.uid()));
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'proactive_opt_in' and policyname = 'proactive_opt_in_update'
  ) then
    create policy proactive_opt_in_update on horsegpt.proactive_opt_in
      for update to authenticated
      using (user_id = (select auth.uid()))
      with check (user_id = (select auth.uid()));
  end if;
end $$;
revoke all on horsegpt.proactive_opt_in from public, anon, authenticated;
grant select, insert, update on horsegpt.proactive_opt_in to authenticated;

create table if not exists horsegpt.proactive_greetings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  filled_facts jsonb not null default '[]'::jsonb,
  missing_gaps jsonb not null default '[]'::jsonb,
  invite_uuids uuid[] not null default '{}',
  status text not null default 'ready' check (status in ('ready', 'shown', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_proactive_greetings_user on horsegpt.proactive_greetings (user_id, status);
alter table horsegpt.proactive_greetings enable row level security;
alter table horsegpt.proactive_greetings force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'proactive_greetings' and policyname = 'proactive_greetings_own'
  ) then
    create policy proactive_greetings_own on horsegpt.proactive_greetings
      for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
  end if;
end $$;
revoke all on horsegpt.proactive_greetings from public, anon, authenticated;
grant select on horsegpt.proactive_greetings to authenticated;

create or replace function horsegpt.proactive_enqueue(p_user uuid, p_slug text, p_title text, p_href text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_trig uuid;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_user is distinct from (select auth.uid()) and not horsegpt.is_admin() then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  select t.id into v_trig from horsegpt.proactive_triggers t where t.slug = p_slug and t.status = 'active';
  if v_trig is null then return null; end if;
  insert into horsegpt.proactive_nudges (user_id, trigger_id, status, href, card_title, channel)
  values (p_user, v_trig, 'queued', p_href, p_title, 'daysheet')
  returning id into v_id;
  return v_id;
end $$;
revoke all on function horsegpt.proactive_enqueue(uuid, text, text, text) from public, anon;
grant execute on function horsegpt.proactive_enqueue(uuid, text, text, text) to authenticated;
