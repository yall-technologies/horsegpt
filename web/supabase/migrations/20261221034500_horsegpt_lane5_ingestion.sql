-- Lane 5: continuous ingestion and 3-way match workers. Additive.
-- Undo: supabase/undo/UNDO_20261221034500_horsegpt_lane5_ingestion.sql

create table if not exists horsegpt.ingest_scrapers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  enabled boolean not null default true,
  cadence_minutes integer not null default 60,
  rate_per_minute integer not null default 10,
  timeout_ms integer not null default 8000,
  last_exit text not null default 'no-work',
  updated_at timestamptz not null default now()
);
create index if not exists idx_ingest_scrapers_enabled on horsegpt.ingest_scrapers (enabled, slug);
alter table horsegpt.ingest_scrapers enable row level security;
alter table horsegpt.ingest_scrapers force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ingest_scrapers' and policyname = 'ingest_scrapers_admin'
  ) then
    create policy ingest_scrapers_admin on horsegpt.ingest_scrapers
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ingest_scrapers' and policyname = 'ingest_scrapers_admin_write'
  ) then
    create policy ingest_scrapers_admin_write on horsegpt.ingest_scrapers
      for update to authenticated
      using (horsegpt.is_admin() and (select auth.uid()) is not null)
      with check (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.ingest_scrapers from public, anon, authenticated;
grant select, update on horsegpt.ingest_scrapers to authenticated;

insert into horsegpt.ingest_scrapers (slug, label) values
  ('rulebook_watch', 'Rulebook watch pages'),
  ('results_feed', 'Results feed'),
  ('directory_refresh', 'Directory refresh')
on conflict (slug) do nothing;

create table if not exists horsegpt.ingest_runs (
  id uuid primary key default gen_random_uuid(),
  scraper_id uuid not null references horsegpt.ingest_scrapers(id),
  provenance_kind text not null default 'verified' check (provenance_kind in ('given', 'linked', 'inferred', 'verified')),
  source_url text,
  fetched_at timestamptz not null default now(),
  confidence_score numeric(5,4) not null default 1.0,
  exit_gate text not null default 'no-work' check (exit_gate in ('no-work', 'worked', 'timeout', 'killed')),
  status text not null default 'done' check (status in ('queued', 'running', 'done', 'failed'))
);
create index if not exists idx_ingest_runs_scraper on horsegpt.ingest_runs (scraper_id, status);
alter table horsegpt.ingest_runs enable row level security;
alter table horsegpt.ingest_runs force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'ingest_runs' and policyname = 'ingest_runs_admin'
  ) then
    create policy ingest_runs_admin on horsegpt.ingest_runs
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.ingest_runs from public, anon, authenticated;
grant select on horsegpt.ingest_runs to authenticated;

create table if not exists horsegpt.three_way_jobs (
  id uuid primary key default gen_random_uuid(),
  left_uuid uuid not null,
  mid_uuid uuid,
  right_uuid uuid,
  match_kind text not null default 'three_way',
  status text not null default 'pending' check (status in ('pending', 'matched', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists idx_three_way_jobs_status on horsegpt.three_way_jobs (status, created_at desc);
create index if not exists idx_three_way_jobs_left on horsegpt.three_way_jobs (left_uuid);
alter table horsegpt.three_way_jobs enable row level security;
alter table horsegpt.three_way_jobs force row level security;
do $$
begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'horsegpt' and tablename = 'three_way_jobs' and policyname = 'three_way_jobs_admin'
  ) then
    create policy three_way_jobs_admin on horsegpt.three_way_jobs
      for select to authenticated using (horsegpt.is_admin() and (select auth.uid()) is not null);
  end if;
end $$;
revoke all on horsegpt.three_way_jobs from public, anon, authenticated;
grant select on horsegpt.three_way_jobs to authenticated;

create or replace function horsegpt.ingest_tick(p_slug text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_row horsegpt.ingest_scrapers;
begin
  if not horsegpt.is_admin() or (select auth.uid()) is null then
    raise exception 'Only an admin can do that' using errcode = '42501';
  end if;
  select * into v_row from horsegpt.ingest_scrapers where slug = p_slug;
  if v_row.id is null then return 'missing'; end if;
  if v_row.enabled = false then
    update horsegpt.ingest_scrapers set last_exit = 'killed', updated_at = now() where id = v_row.id;
    insert into horsegpt.ingest_runs (scraper_id, exit_gate, status) values (v_row.id, 'killed', 'done');
    return 'killed';
  end if;
  update horsegpt.ingest_scrapers set last_exit = 'no-work', updated_at = now() where id = v_row.id;
  insert into horsegpt.ingest_runs (scraper_id, exit_gate, status) values (v_row.id, 'no-work', 'done');
  return 'no-work';
end $$;
revoke all on function horsegpt.ingest_tick(text) from public, anon;
grant execute on function horsegpt.ingest_tick(text) to authenticated;
