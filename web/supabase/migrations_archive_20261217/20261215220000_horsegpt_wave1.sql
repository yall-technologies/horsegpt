-- HorseGPT wave 1 (2026-12-15). Target: Supabase project "HorseGPT APP".
-- Everything lives in two NEW schemas:
--   horsegpt          app tables (exposed to the Data API; row-level security on every table)
--   horsegpt_lockbox  private chats (NOT exposed; no grants; reached only through the door functions below)
-- Nothing here reads or changes the fleet_ops or mail schemas, or the public schema.
-- Rules followed: 04-ops/database-rules.md (RLS on, (select auth.uid()), policy columns indexed, no USING (true)).

create extension if not exists pgcrypto with schema extensions;

create schema if not exists horsegpt;
create schema if not exists horsegpt_lockbox;

revoke all on schema horsegpt_lockbox from public;
grant usage on schema horsegpt to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function horsegpt.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- accounts: one per signed-up person (18+ only). Made ONLY by the sign-up trigger.
-- ---------------------------------------------------------------------------
create table horsegpt.accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 60),
  residence_state text check (residence_state ~ '^[A-Z]{2}$'),
  is_18_plus boolean not null check (is_18_plus),
  invited_by uuid references auth.users (id) on delete set null,
  invite_id uuid,
  status text not null default 'active' check (status in ('active', 'frozen', 'banned')),
  created_at timestamptz not null default now()
);
create index accounts_invited_by_idx on horsegpt.accounts (invited_by);

create table horsegpt.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  note text
);

create or replace function horsegpt.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.accounts a
    where a.user_id = (select auth.uid()) and a.status = 'active'
  );
$$;

create or replace function horsegpt.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.admins ad where ad.user_id = (select auth.uid()))
     and horsegpt.is_member();
$$;

-- ---------------------------------------------------------------------------
-- invite_links: one-time links made by an admin, each tied to one email
-- (Kinnon 2026-12-15). The email itself is kept in the lockbox, not here.
-- ---------------------------------------------------------------------------
create table horsegpt.invite_links (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    default translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_')
    check (code ~ '^[A-Za-z0-9_-]{12,40}$'),
  created_by uuid references auth.users (id) on delete set null, -- null = made at setup
  label text check (label is null or char_length(label) <= 60),
  -- Kinnon 2026-12-15: each invite is tied to the invited person's email. Only a hash sits here;
  -- the email itself sits in the lockbox (horsegpt_lockbox.invite_contacts).
  invitee_email_hash text not null check (invitee_email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
create index invite_links_created_by_idx on horsegpt.invite_links (created_by);
create index invite_links_used_by_idx on horsegpt.invite_links (used_by);

-- Anyone (signed out too) may ask whether a code can still be used. Answers one word only.
create or replace function horsegpt.invite_status(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when i.revoked_at is not null then 'revoked'
      when i.used_at is not null then 'used'
      when i.expires_at < now() then 'expired'
      else 'ok' end
    from horsegpt.invite_links i where i.code = p_code
  ), 'unknown');
$$;

create or replace function horsegpt.email_hash(p_email text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex');
$$;

create or replace function horsegpt.revoke_invite(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can turn off invite links' using errcode = '42501';
  end if;
  update horsegpt.invite_links set revoked_at = now()
  where id = p_id and used_at is null and revoked_at is null;
end $$;

-- ---------------------------------------------------------------------------
-- lockbox: chats, keyed on a random link_id (never on the user id).
-- ---------------------------------------------------------------------------
create table horsegpt_lockbox.links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  link_id uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table horsegpt_lockbox.conversations (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  title text not null default 'New chat' check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lockbox_conversations_link_idx on horsegpt_lockbox.conversations (link_id, updated_at desc);

create table horsegpt_lockbox.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references horsegpt_lockbox.conversations (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  citations jsonb not null default '[]'::jsonb,
  actions jsonb not null default '[]'::jsonb,
  model text,
  created_at timestamptz not null default now()
);
create index lockbox_messages_conv_idx on horsegpt_lockbox.messages (conversation_id, created_at);
create index lockbox_messages_link_idx on horsegpt_lockbox.messages (link_id);

alter table horsegpt_lockbox.links enable row level security;
alter table horsegpt_lockbox.links force row level security;
alter table horsegpt_lockbox.conversations enable row level security;
alter table horsegpt_lockbox.conversations force row level security;
alter table horsegpt_lockbox.messages enable row level security;
alter table horsegpt_lockbox.messages force row level security;
-- No policies and no grants: deny all to anon/authenticated. Only the door functions below get in.

create or replace function horsegpt_lockbox.my_link()
returns uuid language sql stable security definer set search_path = '' as $$
  select l.link_id from horsegpt_lockbox.links l
  where l.user_id = (select auth.uid()) and horsegpt.is_member();
$$;
revoke all on function horsegpt_lockbox.my_link() from public;

create table horsegpt_lockbox.invite_contacts (
  invite_id uuid primary key references horsegpt.invite_links (id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.invite_contacts enable row level security;
alter table horsegpt_lockbox.invite_contacts force row level security;

create or replace function horsegpt.create_invite(p_email text, p_label text default null)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_id uuid;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can make invite links' using errcode = '42501';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'HG_ALREADY_MEMBER: that email already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_email_hash)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.email_hash(v_email))
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $$;

-- Admin list of invites, with the email they are tied to (read through the lockbox door).
create or replace function horsegpt.invite_list()
returns table (id uuid, code text, email text, label text, created_at timestamptz, expires_at timestamptz,
               used_at timestamptz, revoked_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see invite links' using errcode = '42501';
  end if;
  return query
    select i.id, i.code, c.email, i.label, i.created_at, i.expires_at, i.used_at, i.revoked_at,
           horsegpt.invite_status(i.code)
    from horsegpt.invite_links i left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
    order by i.created_at desc limit 500;
end $$;

create or replace function horsegpt.chat_list()
returns table (id uuid, title text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.updated_at from horsegpt_lockbox.conversations c
  where c.link_id = horsegpt_lockbox.my_link()
  order by c.updated_at desc limit 50;
$$;

create or replace function horsegpt.chat_messages(p_conversation uuid)
returns table (id uuid, role text, content text, citations jsonb, actions jsonb, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.role, m.content, m.citations, m.actions, m.created_at
  from horsegpt_lockbox.messages m
  where m.conversation_id = p_conversation and m.link_id = horsegpt_lockbox.my_link()
  order by m.created_at limit 200;
$$;

create or replace function horsegpt.chat_new(p_title text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.conversations (link_id, title)
  values (v_link, left(coalesce(nullif(btrim(p_title), ''), 'New chat'), 120))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.chat_add_message(
  p_conversation uuid, p_role text, p_content text,
  p_citations jsonb default '[]'::jsonb, p_actions jsonb default '[]'::jsonb, p_model text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.conversations c
                 where c.id = p_conversation and c.link_id = v_link) then
    raise exception 'Chat not found' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations, actions, model)
  values (p_conversation, v_link, p_role, p_content, coalesce(p_citations, '[]'::jsonb),
          coalesce(p_actions, '[]'::jsonb), p_model)
  returning id into v_id;
  update horsegpt_lockbox.conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $$;

create or replace function horsegpt.chat_delete(p_conversation uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt_lockbox.conversations c
  where c.id = p_conversation and c.link_id = horsegpt_lockbox.my_link();
$$;

-- ---------------------------------------------------------------------------
-- Sign-up gate: runs when Supabase Auth creates a login. No valid invite code,
-- or no "18 or older" answer, means the login is refused (the whole insert fails).
-- ---------------------------------------------------------------------------
create or replace function horsegpt.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := v_meta ->> 'invite_code';
  v_inv horsegpt.invite_links%rowtype;
begin
  if v_code is null or v_code = '' then
    raise exception 'HG_INVITE_REQUIRED: HorseGPT is invite-only' using errcode = 'P0001';
  end if;
  select * into v_inv from horsegpt.invite_links i where i.code = v_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = 'P0001';
  end if;
  if v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(new.email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = 'P0001';
  end if;
  if coalesce((v_meta ->> 'is_18_plus')::boolean, false) is not true then
    raise exception 'HG_UNDER_18: accounts are for people 18 or older' using errcode = 'P0001';
  end if;
  insert into horsegpt.accounts (user_id, first_name, last_name, residence_state, is_18_plus, invited_by, invite_id)
  values (new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
          nullif(upper(v_meta ->> 'residence_state'), ''), true, v_inv.created_by, v_inv.id);
  update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_inv.id;
  insert into horsegpt_lockbox.links (user_id) values (new.id);
  return new;
end $$;

drop trigger if exists horsegpt_on_auth_user_created on auth.users;
create trigger horsegpt_on_auth_user_created
  after insert on auth.users
  for each row execute function horsegpt.handle_new_user();

-- ---------------------------------------------------------------------------
-- profiles: farm, business, rider, trainer, event, producer pages.
-- Youth rule: a rider marked as under 18 is stored as initials only.
-- ---------------------------------------------------------------------------
create type horsegpt.profile_kind as enum ('farm', 'business', 'rider', 'trainer', 'event', 'producer');

create table horsegpt.profiles (
  id uuid primary key default gen_random_uuid(),
  kind horsegpt.profile_kind not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 70),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  is_minor boolean not null default false,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  about text check (about is null or char_length(about) <= 2000),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  website text check (website is null or website ~ '^https://[^ ]+$'),
  disciplines text[] not null default '{}' check (cardinality(disciplines) <= 12),
  event_start date,
  event_end date,
  venue text check (venue is null or char_length(venue) <= 120),
  visibility text not null default 'members' check (visibility in ('members', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_minor_initials check (
    not is_minor or (kind = 'rider' and name ~ '^([A-Z]\. ?){1,3}$')),
  constraint profiles_event_dates check (event_end is null or event_start is null or event_end >= event_start)
);
create index profiles_owner_idx on horsegpt.profiles (owner_id);
create index profiles_kind_name_idx on horsegpt.profiles (kind, lower(name));
create index profiles_visibility_idx on horsegpt.profiles (visibility);
create trigger profiles_touch before update on horsegpt.profiles
  for each row execute function horsegpt.touch_updated_at();

-- ---------------------------------------------------------------------------
-- animals: horses (and other animals) a member adds, optionally inside one of
-- their own farm or business profiles. registry_ref links to a registry horse.
-- ---------------------------------------------------------------------------
create table horsegpt.animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  farm_id uuid references horsegpt.profiles (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  barn_name text check (barn_name is null or char_length(barn_name) <= 60),
  species text not null default 'horse' check (species in ('horse', 'donkey', 'mule', 'other')),
  breed text check (breed is null or char_length(breed) <= 60),
  sex text check (sex is null or sex in ('mare', 'stallion', 'gelding', 'filly', 'colt', 'unknown')),
  color text check (color is null or char_length(color) <= 40),
  foal_year int check (foal_year is null or foal_year between 1950 and 2100),
  sire text check (sire is null or char_length(sire) <= 120),
  dam text check (dam is null or char_length(dam) <= 120),
  registry_ref text check (registry_ref is null or char_length(registry_ref) <= 80),
  visibility text not null default 'members' check (visibility in ('members', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index animals_owner_idx on horsegpt.animals (owner_id);
create index animals_farm_idx on horsegpt.animals (farm_id);
create index animals_name_idx on horsegpt.animals (lower(name));
create index animals_visibility_idx on horsegpt.animals (visibility);
create trigger animals_touch before update on horsegpt.animals
  for each row execute function horsegpt.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table horsegpt.accounts enable row level security;
alter table horsegpt.accounts force row level security;
alter table horsegpt.admins enable row level security;
alter table horsegpt.admins force row level security;
alter table horsegpt.invite_links enable row level security;
alter table horsegpt.invite_links force row level security;
alter table horsegpt.profiles enable row level security;
alter table horsegpt.profiles force row level security;
alter table horsegpt.animals enable row level security;
alter table horsegpt.animals force row level security;

-- accounts: you see and edit your own name; admins see all (for the invite list).
create policy accounts_select_own_or_admin on horsegpt.accounts for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy accounts_update_own on horsegpt.accounts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- admins: you can see whether you are one.
create policy admins_select_self on horsegpt.admins for select to authenticated
  using (user_id = (select auth.uid()));

-- invite_links: admins see them; making and turning off go through the functions.
create policy invite_links_select_admin on horsegpt.invite_links for select to authenticated
  using (horsegpt.is_admin());

-- profiles
create policy profiles_select on horsegpt.profiles for select to authenticated
  using (owner_id = (select auth.uid()) or (visibility = 'members' and horsegpt.is_member()));
create policy profiles_insert on horsegpt.profiles for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy profiles_update on horsegpt.profiles for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy profiles_delete on horsegpt.profiles for delete to authenticated
  using (owner_id = (select auth.uid()));

-- animals
create policy animals_select on horsegpt.animals for select to authenticated
  using (owner_id = (select auth.uid()) or (visibility = 'members' and horsegpt.is_member()));
create policy animals_insert on horsegpt.animals for insert to authenticated
  with check (
    owner_id = (select auth.uid()) and horsegpt.is_member()
    and (farm_id is null or exists (
      select 1 from horsegpt.profiles p
      where p.id = farm_id and p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business'))));
create policy animals_update on horsegpt.animals for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (farm_id is null or exists (
      select 1 from horsegpt.profiles p
      where p.id = farm_id and p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business'))));
create policy animals_delete on horsegpt.animals for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Grants (RLS still decides rows). anon gets nothing but invite_status().
-- ---------------------------------------------------------------------------
revoke all on all tables in schema horsegpt from anon, authenticated;
grant select, update (first_name, last_name, residence_state) on horsegpt.accounts to authenticated;
grant select on horsegpt.admins to authenticated;
grant select on horsegpt.invite_links to authenticated;
grant select, insert, update, delete on horsegpt.profiles to authenticated;
grant select, insert, update, delete on horsegpt.animals to authenticated;
grant all on all tables in schema horsegpt to service_role;

revoke all on all functions in schema horsegpt from public, anon, authenticated;
revoke all on all functions in schema horsegpt_lockbox from public, anon, authenticated;
grant execute on function horsegpt.invite_status(text) to anon, authenticated;
grant execute on function horsegpt.is_member() to authenticated;
grant execute on function horsegpt.is_admin() to authenticated;
grant execute on function horsegpt.create_invite(text, text) to authenticated;
grant execute on function horsegpt.invite_list() to authenticated;
grant execute on function horsegpt.revoke_invite(uuid) to authenticated;
grant execute on function horsegpt.chat_list() to authenticated;
grant execute on function horsegpt.chat_messages(uuid) to authenticated;
grant execute on function horsegpt.chat_new(text) to authenticated;
grant execute on function horsegpt.chat_add_message(uuid, text, text, jsonb, jsonb, text) to authenticated;
grant execute on function horsegpt.chat_delete(uuid) to authenticated;
-- touch_updated_at and handle_new_user run only as triggers. Supabase Auth's own role fires the trigger.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema horsegpt, horsegpt_lockbox to supabase_auth_admin;
    grant execute on function horsegpt.handle_new_user() to supabase_auth_admin;
  end if;
end $$;
