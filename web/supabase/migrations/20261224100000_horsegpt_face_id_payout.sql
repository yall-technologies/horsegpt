-- Face ID (a passkey) before a payout is released. Additive. Undo: supabase/undo/UNDO_20261224100000_horsegpt_face_id_payout.sql
-- Keys and checks are written only by the server after it has verified the device's answer. Members can see their own keys, nothing else.
create table if not exists horsegpt.user_passkeys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  credential_id text not null unique,
  public_key_spki text not null,
  algorithm integer not null check (algorithm in (-7, -257)),
  counter bigint not null default 0,
  device_label text not null check (char_length(device_label) between 1 and 80),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists idx_user_passkeys_user on horsegpt.user_passkeys (user_id, created_at desc);
alter table horsegpt.user_passkeys enable row level security;
alter table horsegpt.user_passkeys force row level security;
drop policy if exists user_passkeys_own on horsegpt.user_passkeys;
create policy user_passkeys_own on horsegpt.user_passkeys for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.user_passkeys from public, anon, authenticated;
grant select on horsegpt.user_passkeys to authenticated;
grant select, insert, update, delete on horsegpt.user_passkeys to service_role;

create table if not exists horsegpt.passkey_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('add', 'prove')),
  challenge text not null unique,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  proven_at timestamptz,
  spent_at timestamptz
);
create index if not exists idx_passkey_challenges_user on horsegpt.passkey_challenges (user_id, proven_at desc);
alter table horsegpt.passkey_challenges enable row level security;
alter table horsegpt.passkey_challenges force row level security;
revoke all on horsegpt.passkey_challenges from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.passkey_challenges to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('payout_face_id', '"member_choice"'::jsonb, false, true, 'Face ID before a payout: member_choice (asked once a member links a device), always, or never.', 'text', null, null, 13, false, 'Face ID before a payout', 'Money', null),
  ('payout_face_id_minutes', '5'::jsonb, false, true, 'How long one Face ID check counts before a new one is needed.', 'integer', 1, 60, null, false, 'Face ID check lasts', 'Money', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'accounts-signin', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key in ('payout_face_id', 'payout_face_id_minutes')
on conflict (key) do nothing;

-- Uses up this person's newest check that still counts. One check opens one thing.
create or replace function horsegpt.passkey_proof_use(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_minutes integer;
begin
  select (value #>> '{}')::integer into v_minutes from horsegpt.system_settings where key = 'payout_face_id_minutes';
  select id into v_id from horsegpt.passkey_challenges
   where user_id = p_user and purpose = 'prove' and spent_at is null
     and proven_at > now() - make_interval(mins => coalesce(v_minutes, 0))
   order by proven_at desc limit 1 for update skip locked;
  if v_id is null then return false; end if;
  update horsegpt.passkey_challenges set spent_at = now() where id = v_id;
  return true;
end $$;
revoke all on function horsegpt.passkey_proof_use(uuid) from public, anon, authenticated;
grant execute on function horsegpt.passkey_proof_use(uuid) to service_role;

-- Held here, not only on the screen, so no other way of asking for a release gets past it.
create or replace function horsegpt.guard_payout_face_id()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_who uuid := coalesce((select auth.uid()), new.owner_id); v_rule text;
begin
  if new.stage <> 'released' then return new; end if;
  select value #>> '{}' into v_rule from horsegpt.system_settings where key = 'payout_face_id';
  if v_rule = 'never' then return new; end if;
  if v_rule = 'member_choice' and not exists (select 1 from horsegpt.user_passkeys where user_id = v_who) then return new; end if;
  if not horsegpt.passkey_proof_use(v_who) then
    raise exception 'HG_FACE_ID: check Face ID first' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.guard_payout_face_id() from public, anon, authenticated;
drop trigger if exists guard_payout_face_id on horsegpt.affiliate_gate2;
create trigger guard_payout_face_id before insert or update of stage on horsegpt.affiliate_gate2
  for each row execute function horsegpt.guard_payout_face_id();

-- Both tables join the record graph like every other table. A check becomes a node only when an admin looks it up.
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('user_passkeys', 'id', '{id}', 'document_artifact', 'user_passkey', null, 'device_label', 'user_id', 'belongs_to', true, false, 'Devices members linked for Face ID'),
  ('passkey_challenges', 'id', '{id}', 'document_artifact', 'passkey_challenge', null, null, 'user_id', 'belongs_to', true, true, 'One-time Face ID checks, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists user_passkeys_node on horsegpt.user_passkeys;
create trigger user_passkeys_node after insert or delete or update of device_label, user_id on horsegpt.user_passkeys
  for each row execute function core.sync_node_trigger();
drop trigger if exists passkey_challenges_node on horsegpt.passkey_challenges;
create trigger passkey_challenges_node after delete on horsegpt.passkey_challenges
  for each row execute function core.sync_node_trigger();
