-- Day-1 equine graph, claims, proactive AI, Pocket G1-G12 interconnections. Additive.
-- Undo: supabase/undo/UNDO_20261220180900_horsegpt_day1_equine.sql

alter table horsegpt.animals add column if not exists external_source text;
alter table horsegpt.animals add column if not exists source_url text;
alter table horsegpt.animals add column if not exists fetched_at timestamptz;
alter table horsegpt.animals add column if not exists confidence_score numeric;
alter table horsegpt.animals add column if not exists claim_status text not null default 'claimed';
alter table horsegpt.animals add column if not exists registered boolean not null default true;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'animals_claim_status_check') then
    alter table horsegpt.animals add constraint animals_claim_status_check
      check (claim_status in ('unclaimed', 'pending_verification', 'claimed', 'disputed'));
  end if;
end $$;

create table if not exists horsegpt.claim_match_queue (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid,
  user_id uuid,
  match_kind text not null check (match_kind in ('phone', 'name', 'handle', 'three_way')),
  score integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'merged', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists idx_claim_match_queue_status on horsegpt.claim_match_queue (status, created_at desc);
create index if not exists idx_claim_match_queue_user on horsegpt.claim_match_queue (user_id, status);
alter table horsegpt.claim_match_queue enable row level security;
alter table horsegpt.claim_match_queue force row level security;
create policy claim_match_queue_admin on horsegpt.claim_match_queue
  for select to authenticated using (horsegpt.is_admin() or user_id = (select auth.uid()));
revoke all on horsegpt.claim_match_queue from public, anon, authenticated;
grant select on horsegpt.claim_match_queue to authenticated;

create or replace function horsegpt.claim_match_after_otp(p_phone text, p_name text, p_handle text)
returns setof horsegpt.claim_match_queue
language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into horsegpt.claim_match_queue (animal_id, user_id, match_kind, score, status)
  select a.id, (select auth.uid()), 'name', 80, 'pending'
    from horsegpt.animals a
   where a.claim_status = 'unclaimed'
     and p_name is not null
     and lower(a.name) = lower(btrim(p_name))
   limit 20;
  return query
    select * from horsegpt.claim_match_queue
     where user_id = (select auth.uid())
     order by created_at desc;
end $$;
revoke all on function horsegpt.claim_match_after_otp(text, text, text) from public, anon;
grant execute on function horsegpt.claim_match_after_otp(text, text, text) to authenticated;

create table if not exists horsegpt.proactive_triggers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  throttle_per_day integer not null default 3,
  status text not null default 'active' check (status in ('active', 'paused'))
);
create index if not exists idx_proactive_triggers_status on horsegpt.proactive_triggers (status);
alter table horsegpt.proactive_triggers enable row level security;
alter table horsegpt.proactive_triggers force row level security;
create policy proactive_triggers_read on horsegpt.proactive_triggers
  for select to authenticated using (status = 'active' or horsegpt.is_admin());
revoke all on horsegpt.proactive_triggers from public, anon, authenticated;
grant select on horsegpt.proactive_triggers to authenticated;

create table if not exists horsegpt.proactive_nudges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  trigger_id uuid not null references horsegpt.proactive_triggers(id),
  muted boolean not null default false,
  status text not null default 'queued' check (status in ('queued', 'sent', 'muted', 'skipped')),
  created_at timestamptz not null default now()
);
create index if not exists idx_proactive_nudges_user on horsegpt.proactive_nudges (user_id, status);
alter table horsegpt.proactive_nudges enable row level security;
alter table horsegpt.proactive_nudges force row level security;
create policy proactive_nudges_own on horsegpt.proactive_nudges
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.proactive_nudges from public, anon, authenticated;
grant select on horsegpt.proactive_nudges to authenticated;

insert into horsegpt.proactive_triggers (slug, label) values
  ('care_due', 'Care coming due'),
  ('claim_ready', 'Horses ready to claim')
on conflict (slug) do nothing;
