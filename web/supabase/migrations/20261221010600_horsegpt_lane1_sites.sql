-- Lane 1 Yallsify hosted ranch sites and Ask This Stallion. Additive.
-- Undo: supabase/undo/UNDO_20261221010600_horsegpt_lane1_sites.sql

create table if not exists horsegpt.yallsify_sites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  stallion_uuid uuid,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_yallsify_sites_owner on horsegpt.yallsify_sites (owner_id);
create index if not exists idx_yallsify_sites_stallion on horsegpt.yallsify_sites (stallion_uuid);
alter table horsegpt.yallsify_sites enable row level security;
alter table horsegpt.yallsify_sites force row level security;
drop policy if exists yallsify_sites_read on horsegpt.yallsify_sites;
create policy yallsify_sites_read on horsegpt.yallsify_sites
  for select to anon, authenticated
  using (published or owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.yallsify_sites from public, anon, authenticated;
grant select on horsegpt.yallsify_sites to anon, authenticated;

create table if not exists horsegpt.yallsify_questions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null,
  asker_id uuid,
  question text not null check (char_length(question) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_yallsify_questions_site on horsegpt.yallsify_questions (site_id, created_at desc);
create index if not exists idx_yallsify_questions_asker on horsegpt.yallsify_questions (asker_id);
alter table horsegpt.yallsify_questions enable row level security;
alter table horsegpt.yallsify_questions force row level security;
drop policy if exists yallsify_questions_read on horsegpt.yallsify_questions;
create policy yallsify_questions_read on horsegpt.yallsify_questions
  for select to authenticated
  using (
    asker_id = (select auth.uid())
    or horsegpt.is_admin()
    or exists (
      select 1 from horsegpt.yallsify_sites s
       where s.id = site_id and s.owner_id = (select auth.uid())
    )
  );
revoke all on horsegpt.yallsify_questions from public, anon, authenticated;
grant select on horsegpt.yallsify_questions to authenticated;

create or replace function horsegpt.yallsify_ask(p_site uuid, p_question text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into horsegpt.yallsify_questions (site_id, asker_id, question)
  values (p_site, (select auth.uid()), btrim(p_question))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.yallsify_ask(uuid, text) from public;
grant execute on function horsegpt.yallsify_ask(uuid, text) to anon, authenticated;
