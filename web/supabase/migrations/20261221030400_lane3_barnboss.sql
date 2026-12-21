-- Lane 3 BarnBoss: offline outbox, EN|ES feed boards, chores, free-text taxonomy.
-- Undo: supabase/undo/UNDO_20261221030400_lane3_barnboss.sql


create table if not exists horsegpt.barnboss_outbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  client_key text not null,
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnboss_outbox_owner_id on horsegpt.barnboss_outbox (owner_id);
alter table horsegpt.barnboss_outbox enable row level security;
alter table horsegpt.barnboss_outbox force row level security;
drop policy if exists barnboss_outbox_own on horsegpt.barnboss_outbox;
create policy barnboss_outbox_own on horsegpt.barnboss_outbox
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnboss_outbox from public, anon;
grant select, insert, update, delete on horsegpt.barnboss_outbox to authenticated;



create table if not exists horsegpt.barnboss_feed_boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  barn_label text not null,
  lang text not null default 'en' check (lang in ('en', 'es')),
  board_json jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnboss_feed_boards_owner_id on horsegpt.barnboss_feed_boards (owner_id);
alter table horsegpt.barnboss_feed_boards enable row level security;
alter table horsegpt.barnboss_feed_boards force row level security;
drop policy if exists barnboss_feed_boards_own on horsegpt.barnboss_feed_boards;
create policy barnboss_feed_boards_own on horsegpt.barnboss_feed_boards
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnboss_feed_boards from public, anon;
grant select, insert, update, delete on horsegpt.barnboss_feed_boards to authenticated;



create table if not exists horsegpt.barnboss_chores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  barn_label text not null,
  title text not null,
  assigned_label text,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnboss_chores_owner_id on horsegpt.barnboss_chores (owner_id);
alter table horsegpt.barnboss_chores enable row level security;
alter table horsegpt.barnboss_chores force row level security;
drop policy if exists barnboss_chores_own on horsegpt.barnboss_chores;
create policy barnboss_chores_own on horsegpt.barnboss_chores
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnboss_chores from public, anon;
grant select, insert, update, delete on horsegpt.barnboss_chores to authenticated;



create table if not exists horsegpt.barnboss_free_text (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  kind text not null check (kind in ('feed', 'breed', 'discipline', 'goal')),
  raw_label text not null,
  canonical_label text,
  status text not null default 'pending' check (status in ('pending', 'normalized')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnboss_free_text_owner_id on horsegpt.barnboss_free_text (owner_id);
alter table horsegpt.barnboss_free_text enable row level security;
alter table horsegpt.barnboss_free_text force row level security;
drop policy if exists barnboss_free_text_own on horsegpt.barnboss_free_text;
create policy barnboss_free_text_own on horsegpt.barnboss_free_text
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnboss_free_text from public, anon;
grant select, insert, update, delete on horsegpt.barnboss_free_text to authenticated;

