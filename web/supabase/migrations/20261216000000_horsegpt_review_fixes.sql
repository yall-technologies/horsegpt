-- HorseGPT wave 1: fixes from the fresh code review (2026-12-15).
-- Touches only the horsegpt schema. Every change here can be undone by restoring
-- the earlier function bodies and dropping the new constraints.

-- 1. Youth riders: the page address can never carry a name. A minor rider's slug
--    must be the random "rider-<hex>" form (also blocks keeping an old full-name slug).
alter table horsegpt.profiles
  add constraint profiles_minor_slug check (not is_minor or slug ~ '^rider-[0-9a-f]+(-[0-9a-f]+)*$');

-- 2. Photos: a photo path must sit in the owner's own folder.
alter table horsegpt.accounts
  add constraint accounts_photo_own_folder check (photo_path is null or photo_path like user_id::text || '/%');
alter table horsegpt.profiles
  add constraint profiles_photo_own_folder check (photo_path is null or photo_path like owner_id::text || '/%');
alter table horsegpt.animals
  add constraint animals_photo_own_folder check (photo_path is null or photo_path like owner_id::text || '/%');

-- 3. The email check on the join page only answers for invites that can still be used.
create or replace function horsegpt.invite_email_ok(p_code text, p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.invite_status(p_code) = 'ok'
     and exists (select 1 from horsegpt.invite_links i
                 where i.code = p_code and i.invitee_email_hash = horsegpt.email_hash(coalesce(p_email, '')));
$$;

-- 4. Members can no longer use invites to test whether an email has an account.
--    Only admins are told; for members the invite is made and the sign-up gate
--    refuses a second account for the same email anyway.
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
  if horsegpt.is_admin()
     and exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'HG_ALREADY_MEMBER: that email already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.email_hash(v_email),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $$;

-- 5. The account guard also covers status (the column grant already blocks it; this is the second lock).
create or replace function horsegpt.guard_account_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.member_no is distinct from old.member_no
     or new.invite_id is distinct from old.invite_id or new.is_18_plus is distinct from old.is_18_plus
     or new.status is distinct from old.status then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.invited_by is distinct from old.invited_by
     and coalesce(current_setting('horsegpt.allow_inviter_change', true), 'off') <> 'on' then
    raise exception 'Who invited this member can only be corrected by an admin' using errcode = '42501';
  end if;
  return new;
end $$;

-- 6. Chat limits per member, so one account cannot run up the AI bill:
--    10 questions a minute and 200 a day. Checked before answering and again when saving.
create or replace function horsegpt.chat_quota()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when horsegpt_lockbox.my_link() is null then 'signed_out'
    when (select count(*) from horsegpt_lockbox.messages m
          where m.link_id = horsegpt_lockbox.my_link() and m.role = 'user'
            and m.created_at > now() - interval '1 minute') >= 10 then 'minute'
    when (select count(*) from horsegpt_lockbox.messages m
          where m.link_id = horsegpt_lockbox.my_link() and m.role = 'user'
            and m.created_at > now() - interval '1 day') >= 200 then 'day'
    else 'ok' end;
$$;
create index if not exists lockbox_messages_link_time_idx on horsegpt_lockbox.messages (link_id, created_at desc);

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
  if p_role = 'user' and horsegpt.chat_quota() <> 'ok' then
    raise exception 'HG_CHAT_LIMIT: too many questions; wait and try again' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations, actions, model)
  values (p_conversation, v_link, p_role, p_content, coalesce(p_citations, '[]'::jsonb),
          coalesce(p_actions, '[]'::jsonb), p_model)
  returning id into v_id;
  update horsegpt_lockbox.conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $$;

revoke all on function horsegpt.chat_quota() from public, anon, authenticated;
grant execute on function horsegpt.chat_quota() to authenticated;
revoke all on function horsegpt.invite_email_ok(text, text) from public;
grant execute on function horsegpt.invite_email_ok(text, text) to anon, authenticated;
