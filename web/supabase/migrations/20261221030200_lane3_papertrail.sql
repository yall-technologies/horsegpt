-- Lane 3 PaperTrail: G1 formats, G5 upload_fields, G9 second checker, media safety, CSV maps.
-- Undo: supabase/undo/UNDO_20261221030200_lane3_papertrail.sql


create table if not exists horsegpt.papertrail_formats (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  code_key text not null unique,
  label text not null,
  format_json jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_papertrail_formats_code_key on horsegpt.papertrail_formats (code_key);
alter table horsegpt.papertrail_formats enable row level security;
alter table horsegpt.papertrail_formats force row level security;
drop policy if exists papertrail_formats_own on horsegpt.papertrail_formats;
drop policy if exists papertrail_formats_read on horsegpt.papertrail_formats;
create policy papertrail_formats_read on horsegpt.papertrail_formats
  for select to authenticated
  using (status = 'active' or horsegpt.is_admin() or (select auth.uid()) is not null);
drop policy if exists papertrail_formats_admin on horsegpt.papertrail_formats;
create policy papertrail_formats_admin on horsegpt.papertrail_formats
  for all to authenticated
  using (horsegpt.is_admin() and (select auth.uid()) is not null)
  with check (horsegpt.is_admin() and (select auth.uid()) is not null);
revoke all on horsegpt.papertrail_formats from public, anon;
grant select, insert, update, delete on horsegpt.papertrail_formats to authenticated;



create table if not exists horsegpt.papertrail_upload_fields (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  upload_id uuid,
  animal_id uuid,
  field_key text not null,
  page integer,
  box text,
  quote text,
  status text not null default 'mapped' check (status in ('mapped', 'conflict', 'asked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_papertrail_upload_fields_owner_id on horsegpt.papertrail_upload_fields (owner_id);
alter table horsegpt.papertrail_upload_fields enable row level security;
alter table horsegpt.papertrail_upload_fields force row level security;
drop policy if exists papertrail_upload_fields_own on horsegpt.papertrail_upload_fields;
create policy papertrail_upload_fields_own on horsegpt.papertrail_upload_fields
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.papertrail_upload_fields from public, anon;
grant select, insert, update, delete on horsegpt.papertrail_upload_fields to authenticated;



create table if not exists horsegpt.papertrail_second_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  conflict_kind text not null check (conflict_kind in ('foal_date', 'sire', 'dam', 'owner', 'other')),
  left_quote text not null,
  right_quote text not null,
  question text not null,
  status text not null default 'open' check (status in ('open', 'answered', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_papertrail_second_checks_owner_id on horsegpt.papertrail_second_checks (owner_id);
alter table horsegpt.papertrail_second_checks enable row level security;
alter table horsegpt.papertrail_second_checks force row level security;
drop policy if exists papertrail_second_checks_own on horsegpt.papertrail_second_checks;
create policy papertrail_second_checks_own on horsegpt.papertrail_second_checks
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.papertrail_second_checks from public, anon;
grant select, insert, update, delete on horsegpt.papertrail_second_checks to authenticated;



create table if not exists horsegpt.papertrail_media_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  source_path text not null,
  stripped_path text,
  thumb_webp_path text,
  signed_url_expires_at timestamptz,
  exif_stripped boolean not null default false,
  gps_stripped boolean not null default false,
  status text not null default 'queued' check (status in ('queued', 'ready', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_papertrail_media_jobs_owner_id on horsegpt.papertrail_media_jobs (owner_id);
alter table horsegpt.papertrail_media_jobs enable row level security;
alter table horsegpt.papertrail_media_jobs force row level security;
drop policy if exists papertrail_media_jobs_own on horsegpt.papertrail_media_jobs;
create policy papertrail_media_jobs_own on horsegpt.papertrail_media_jobs
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.papertrail_media_jobs from public, anon;
grant select, insert, update, delete on horsegpt.papertrail_media_jobs to authenticated;



create table if not exists horsegpt.papertrail_csv_maps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  source_column text not null,
  target_field text not null,
  status text not null default 'matched' check (status in ('matched', 'ignored')),
  created_at timestamptz not null default now()
);
create index if not exists idx_papertrail_csv_maps_owner_id on horsegpt.papertrail_csv_maps (owner_id);
alter table horsegpt.papertrail_csv_maps enable row level security;
alter table horsegpt.papertrail_csv_maps force row level security;
drop policy if exists papertrail_csv_maps_own on horsegpt.papertrail_csv_maps;
create policy papertrail_csv_maps_own on horsegpt.papertrail_csv_maps
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.papertrail_csv_maps from public, anon;
grant select, insert, update, delete on horsegpt.papertrail_csv_maps to authenticated;


insert into horsegpt.papertrail_formats (code_key, label, format_json) values
  ('equi_stat', 'Equi-Stat', '{"keys":["horse","placing","time"]}'::jsonb),
  ('aqha', 'AQHA', '{"keys":["registered_name","reg_no","sire","dam"]}'::jsonb),
  ('nbha', 'NBHA', '{"keys":["horse","rider","time"]}'::jsonb),
  ('wpra', 'WPRA', '{"keys":["horse","rider","event"]}'::jsonb)
on conflict (code_key) do nothing;

create or replace function horsegpt.papertrail_save_format(p_code text, p_label text, p_json jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null or not horsegpt.is_admin() then
    raise exception 'Admin only' using errcode = '42501';
  end if;
  insert into horsegpt.papertrail_formats (code_key, label, format_json)
  values (p_code, p_label, coalesce(p_json, '{}'::jsonb))
  on conflict (code_key) do update set label = excluded.label, format_json = excluded.format_json
  returning id into v_id;
  return v_id;
end $$;
revoke all on function horsegpt.papertrail_save_format(text, text, jsonb) from public, anon;
grant execute on function horsegpt.papertrail_save_format(text, text, jsonb) to authenticated;
