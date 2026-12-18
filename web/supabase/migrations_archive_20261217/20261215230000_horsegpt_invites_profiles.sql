-- HorseGPT wave 1, part 2 (2026-12-15). Target: Supabase project "HorseGPT APP", schemas horsegpt / horsegpt_lockbox
-- and the storage bucket "photos". Nothing here touches fleet_ops, mail or public.
-- Adds the invite tracking rules: every member can invite; sent / opened / joined times and channel;
-- who-invited-whom set once, admin-only correction with a log; the full chain back to the first member;
-- each member's own counts; admin search. Adds a permanent member number and profile set-up fields + photos.
-- No money moves in wave 1: accounts.invited_by + accounts.invite_id IS the referral record a later payout
-- ledger reads. Nothing here pays, accrues or promises anything.

-- ---------------------------------------------------------------------------
-- accounts: permanent member number + profile set-up fields
-- ---------------------------------------------------------------------------
alter table horsegpt.accounts
  add column member_no bigint generated always as identity,
  add column roles text[] not null default '{}'
    check (roles <@ array['rider','trainer','owner','breeder','producer','farm','business','fan']::text[]),
  add column city text check (city is null or char_length(city) <= 80),
  add column photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  add column setup_done_at timestamptz;
alter table horsegpt.accounts add constraint accounts_member_no_key unique (member_no);
grant update (roles, city, photo_path, setup_done_at) on horsegpt.accounts to authenticated;

alter table horsegpt.profiles add column photo_path text check (photo_path is null or char_length(photo_path) <= 200);
alter table horsegpt.animals add column photo_path text check (photo_path is null or char_length(photo_path) <= 200);

-- Members may read the public-facing name card of other active members (directory, chain, inviter name).
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', a.roles, a.city, a.residence_state, a.photo_path
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member();
$$;


-- Find a member by their permanent number (for share links); members only.
create or replace function horsegpt.member_lookup(p_member_no bigint)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.user_id from horsegpt.accounts a
  where a.member_no = p_member_no and a.status = 'active' and horsegpt.is_member();
$$;

-- ---------------------------------------------------------------------------
-- invite tracking
-- ---------------------------------------------------------------------------
alter table horsegpt.invite_links
  add column channel text not null default 'copy' check (channel in ('copy', 'text', 'email', 'qr', 'other')),
  add column sent_at timestamptz,
  add column opened_at timestamptz,
  add column open_count int not null default 0 check (open_count >= 0);

-- Opening an invite page records the first-open time (and a count). Signed-out visitors may call it.
create or replace function horsegpt.invite_open(p_code text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_status text := horsegpt.invite_status(p_code);
begin
  if v_status = 'ok' then
    update horsegpt.invite_links
       set opened_at = coalesce(opened_at, now()), open_count = least(open_count + 1, 1000000)
     where code = p_code;
  end if;
  return v_status;
end $$;


-- Lets the sign-up page say "this invite is for a different email" before trying (holders of a code only).
create or replace function horsegpt.invite_email_ok(p_code text, p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.invite_links i
                 where i.code = p_code and i.invitee_email_hash = horsegpt.email_hash(coalesce(p_email, '')));
$$;

-- Every active member can invite (admins without a daily cap; members up to 25 a day).
drop function if exists horsegpt.create_invite(text, text);
create or replace function horsegpt.create_invite(p_email text, p_label text default null, p_channel text default 'copy')
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= 25 then
    raise exception 'HG_INVITE_LIMIT: 25 invites a day; try again tomorrow' using errcode = '54000';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'HG_ALREADY_MEMBER: that email already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.email_hash(v_email),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $$;

-- The inviter marks a link as sent, and how (copy, text, email, qr, other).
create or replace function horsegpt.mark_invite_sent(p_id uuid, p_channel text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.invite_links
     set sent_at = coalesce(sent_at, now()),
         channel = case when p_channel in ('copy', 'text', 'email', 'qr', 'other') then p_channel else channel end
   where id = p_id and created_by = (select auth.uid()) and horsegpt.is_member();
end $$;

-- Members may turn off their own unused links; admins any.
create or replace function horsegpt.revoke_invite(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.invite_links set revoked_at = now()
  where id = p_id and used_at is null and revoked_at is null
    and (created_by = (select auth.uid()) or horsegpt.is_admin());
end $$;

-- A member's own invites (with the email they typed).
create or replace function horsegpt.my_invites()
returns table (id uuid, code text, email text, label text, channel text, created_at timestamptz, sent_at timestamptz,
               opened_at timestamptz, used_at timestamptz, revoked_at timestamptz, expires_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select i.id, i.code, c.email, i.label, i.channel, i.created_at, i.sent_at, i.opened_at, i.used_at, i.revoked_at,
         i.expires_at, horsegpt.invite_status(i.code)
  from horsegpt.invite_links i left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
  where i.created_by = (select auth.uid()) and horsegpt.is_member()
  order by i.created_at desc limit 500;
$$;

create or replace function horsegpt.my_invite_counts()
returns table (made int, sent int, opened int, joined int)
language sql stable security definer set search_path = '' as $$
  select count(*)::int,
         count(*) filter (where i.sent_at is not null)::int,
         count(*) filter (where i.opened_at is not null)::int,
         count(*) filter (where i.used_at is not null)::int
  from horsegpt.invite_links i
  where i.created_by = (select auth.uid()) and horsegpt.is_member();
$$;

-- Admin: every invite, searchable by email, label, code or inviter name.
drop function if exists horsegpt.invite_list();
create or replace function horsegpt.invite_list(p_search text default null)
returns table (id uuid, code text, email text, label text, channel text, inviter_id uuid, inviter_name text,
               created_at timestamptz, sent_at timestamptz, opened_at timestamptz, used_at timestamptz,
               used_by uuid, revoked_at timestamptz, expires_at timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see all invite links' using errcode = '42501';
  end if;
  return query
    select i.id, i.code, c.email, i.label, i.channel, i.created_by,
           case when a.user_id is null then 'Setup' else a.first_name || ' ' || a.last_name end,
           i.created_at, i.sent_at, i.opened_at, i.used_at, i.used_by, i.revoked_at, i.expires_at,
           horsegpt.invite_status(i.code)
    from horsegpt.invite_links i
    left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
    left join horsegpt.accounts a on a.user_id = i.created_by
    where v_q is null
       or position(v_q in lower(coalesce(c.email, ''))) > 0
       or position(v_q in lower(coalesce(i.label, ''))) > 0
       or position(v_q in lower(i.code)) > 0
       or position(v_q in lower(coalesce(a.first_name || ' ' || a.last_name, ''))) > 0
    order by i.created_at desc limit 5000;
end $$;

-- ---------------------------------------------------------------------------
-- who-invited-whom: set once at sign-up; only an admin can correct it, and every correction is logged
-- ---------------------------------------------------------------------------
create table horsegpt.inviter_corrections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  old_inviter uuid references auth.users (id) on delete set null,
  new_inviter uuid references auth.users (id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  corrected_by uuid references auth.users (id) on delete set null,
  corrected_at timestamptz not null default now()
);
create index inviter_corrections_user_idx on horsegpt.inviter_corrections (user_id);
create index inviter_corrections_old_idx on horsegpt.inviter_corrections (old_inviter);
create index inviter_corrections_new_idx on horsegpt.inviter_corrections (new_inviter);
create index inviter_corrections_by_idx on horsegpt.inviter_corrections (corrected_by);
alter table horsegpt.inviter_corrections enable row level security;
alter table horsegpt.inviter_corrections force row level security;
create policy inviter_corrections_admin_select on horsegpt.inviter_corrections for select to authenticated
  using (horsegpt.is_admin());
grant select on horsegpt.inviter_corrections to authenticated;

create or replace function horsegpt.admin_correct_inviter(p_user uuid, p_new_inviter uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old uuid;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can correct who invited whom' using errcode = '42501';
  end if;
  if p_user = p_new_inviter then raise exception 'A member cannot be their own inviter' using errcode = '22023'; end if;
  if p_new_inviter is not null and not exists (select 1 from horsegpt.accounts where user_id = p_new_inviter) then
    raise exception 'New inviter is not a member' using errcode = '22023';
  end if;
  -- refuse loops: the new inviter must not sit below p_user in the chain
  if p_new_inviter is not null and exists (
      with recursive up as (
        select a.user_id, a.invited_by, 1 as d from horsegpt.accounts a where a.user_id = p_new_inviter
        union all
        select a.user_id, a.invited_by, up.d + 1 from horsegpt.accounts a join up on a.user_id = up.invited_by where up.d < 10000)
      select 1 from up where up.user_id = p_user) then
    raise exception 'That change would make a loop in the invite chain' using errcode = '22023';
  end if;
  select invited_by into v_old from horsegpt.accounts where user_id = p_user for update;
  if not found then raise exception 'Member not found' using errcode = '22023'; end if;
  insert into horsegpt.inviter_corrections (user_id, old_inviter, new_inviter, reason, corrected_by)
  values (p_user, v_old, p_new_inviter, btrim(p_reason), (select auth.uid()));
  perform set_config('horsegpt.allow_inviter_change', 'on', true);
  update horsegpt.accounts set invited_by = p_new_inviter where user_id = p_user;
  perform set_config('horsegpt.allow_inviter_change', 'off', true);
end $$;

-- Belt and braces: invited_by / invite_id / is_18_plus / status never change except through the admin function.
create or replace function horsegpt.guard_account_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.member_no is distinct from old.member_no
     or new.invite_id is distinct from old.invite_id or new.is_18_plus is distinct from old.is_18_plus then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.invited_by is distinct from old.invited_by
     and coalesce(current_setting('horsegpt.allow_inviter_change', true), 'off') <> 'on' then
    raise exception 'Who invited this member can only be corrected by an admin' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger accounts_guard before update on horsegpt.accounts
  for each row execute function horsegpt.guard_account_fields();

-- The full chain from a member back to the first member (any depth). Members see their own; admins anyone's.
create or replace function horsegpt.invite_chain(p_user uuid default null)
returns table (depth int, user_id uuid, member_no bigint, display_name text, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := coalesce(p_user, (select auth.uid()));
begin
  if not horsegpt.is_member() or (v_user <> (select auth.uid()) and not horsegpt.is_admin()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    with recursive up as (
      select a.user_id, a.invited_by, 0 as d from horsegpt.accounts a where a.user_id = v_user
      union all
      select a.user_id, a.invited_by, up.d + 1 from horsegpt.accounts a join up on a.user_id = up.invited_by
      where up.d < 10000)
    select up.d, up.user_id, a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', a.created_at
    from up join horsegpt.accounts a on a.user_id = up.user_id
    order by up.d;
end $$;

-- ---------------------------------------------------------------------------
-- profile photos: private bucket "photos"; each member writes only under their own folder; members can view.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy horsegpt_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy horsegpt_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos' and horsegpt.is_member());

-- ---------------------------------------------------------------------------
-- grants
-- ---------------------------------------------------------------------------
revoke all on function horsegpt.member_card(uuid), horsegpt.member_lookup(bigint), horsegpt.invite_open(text),
  horsegpt.create_invite(text, text, text), horsegpt.mark_invite_sent(uuid, text), horsegpt.revoke_invite(uuid),
  horsegpt.my_invites(), horsegpt.my_invite_counts(), horsegpt.invite_list(text),
  horsegpt.admin_correct_inviter(uuid, uuid, text), horsegpt.invite_chain(uuid), horsegpt.guard_account_fields()
  from public, anon, authenticated;
revoke all on function horsegpt.invite_email_ok(text, text) from public, anon, authenticated;
grant execute on function horsegpt.invite_open(text), horsegpt.invite_email_ok(text, text) to anon, authenticated;
grant execute on function horsegpt.member_card(uuid), horsegpt.member_lookup(bigint), horsegpt.create_invite(text, text, text),
  horsegpt.mark_invite_sent(uuid, text), horsegpt.revoke_invite(uuid), horsegpt.my_invites(),
  horsegpt.my_invite_counts(), horsegpt.invite_list(text), horsegpt.admin_correct_inviter(uuid, uuid, text),
  horsegpt.invite_chain(uuid) to authenticated;
