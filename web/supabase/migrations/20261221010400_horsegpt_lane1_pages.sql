-- Lane 1 HorsePages, ClubBarn, SaddleAcademy explainers. Additive.
-- Undo: supabase/undo/UNDO_20261221010400_horsegpt_lane1_pages.sql

create table if not exists horsegpt.horsepages_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  entity_uuid uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'business' check (kind in ('person', 'business', 'ranch', 'horse')),
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'pending_verification', 'claimed', 'disputed')),
  town text,
  created_at timestamptz not null default now()
);
create index if not exists idx_horsepages_listings_owner on horsegpt.horsepages_listings (owner_id);
create index if not exists idx_horsepages_listings_entity on horsegpt.horsepages_listings (entity_uuid);
create index if not exists idx_horsepages_listings_claim on horsegpt.horsepages_listings (claim_status, kind);
alter table horsegpt.horsepages_listings enable row level security;
alter table horsegpt.horsepages_listings force row level security;
drop policy if exists horsepages_listings_read on horsegpt.horsepages_listings;
create policy horsepages_listings_read on horsegpt.horsepages_listings
  for select to anon, authenticated
  using (true);
revoke all on horsegpt.horsepages_listings from public, anon, authenticated;
grant select on horsegpt.horsepages_listings to anon, authenticated;

create table if not exists horsegpt.club_barns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  visibility text not null default 'public' check (visibility in ('public', 'members')),
  created_at timestamptz not null default now()
);
create index if not exists idx_club_barns_owner on horsegpt.club_barns (owner_id);
alter table horsegpt.club_barns enable row level security;
alter table horsegpt.club_barns force row level security;
drop policy if exists club_barns_read on horsegpt.club_barns;
create policy club_barns_read on horsegpt.club_barns
  for select to anon, authenticated
  using (visibility = 'public' or (select auth.uid()) is not null or horsegpt.is_admin());
revoke all on horsegpt.club_barns from public, anon, authenticated;
grant select on horsegpt.club_barns to anon, authenticated;

create table if not exists horsegpt.academy_explainers (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  video_url text not null,
  age_gate text not null default '4+' check (age_gate in ('4+', '9+', '13+', '16+', '18+')),
  created_at timestamptz not null default now()
);
create index if not exists idx_academy_explainers_author on horsegpt.academy_explainers (author_id, created_at desc);
alter table horsegpt.academy_explainers enable row level security;
alter table horsegpt.academy_explainers force row level security;
drop policy if exists academy_explainers_read on horsegpt.academy_explainers;
create policy academy_explainers_read on horsegpt.academy_explainers
  for select to anon, authenticated
  using (true);
revoke all on horsegpt.academy_explainers from public, anon, authenticated;
grant select on horsegpt.academy_explainers to anon, authenticated;

create or replace function horsegpt.horsepages_search(p_q text)
returns setof horsegpt.horsepages_listings
language sql stable security definer set search_path = '' as $$
  select l.* from horsegpt.horsepages_listings l
   where p_q is null or btrim(p_q) = ''
      or l.title ilike '%' || btrim(p_q) || '%'
      or coalesce(l.town, '') ilike '%' || btrim(p_q) || '%'
   order by l.claim_status = 'claimed' desc, l.title
   limit horsegpt.setting_int('graph_page_size', 20);
$$;

create or replace function horsegpt.horsepages_publish(p_title text, p_kind text, p_town text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.horsepages_listings (owner_id, entity_uuid, title, kind, claim_status, town)
  values (v_uid, v_uid, btrim(p_title), coalesce(p_kind, 'business'), 'claimed', nullif(btrim(coalesce(p_town, '')), ''))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.horsepages_search(text) from public;
revoke all on function horsegpt.horsepages_publish(text, text, text) from public, anon;
grant execute on function horsegpt.horsepages_search(text) to anon, authenticated;
grant execute on function horsegpt.horsepages_publish(text, text, text) to authenticated;
