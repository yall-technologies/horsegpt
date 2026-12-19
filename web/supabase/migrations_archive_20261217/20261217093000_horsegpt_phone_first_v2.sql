-- HorseGPT phone-first sign-up v2 (thread "Rebuild backend and phone sign-up properly", Dec 16 2026).
-- PRD: https://docs.google.com/document/d/1gj7n2sjj0KqrrIE1elOV4day4Km27gj9BamVVqQQaA4/edit
-- 1) One number format: horsegpt.phone_e164 (10-digit US/Canada -> +1...). phone_hash now hashes the E.164 digits,
--    so "(406) 555-1234", "406-555-1234", "+1 406 555 1234" and Supabase's stored "14065551234" all match.
--    Safe now: 0 phone invites existed when this was written (checked live 05:45Z).
-- 2) handle_new_user: same LIVE body, only the phone match passes '+' || new.phone (Supabase stores digits with country code).
-- 3) Invite by phone: horsegpt.create_phone_invite; lockbox.invite_contacts gets a phone column (email OR phone).
-- 4) Signed-out checks for the join screen: invite_phone_ok, invite_phone_hint, invite_phone_resume_ok (rate limited).
-- 5) my_invites / invite_list / invite_resend show and re-send phone invites (email column shows the number when no email).
-- Undo: web/supabase/undo/UNDO_20261217093000_horsegpt_phone_first_v2.sql

create or replace function horsegpt.phone_e164(p_phone text)
returns text language sql immutable set search_path = '' as $$
  with d as (select btrim(coalesce(p_phone, '')) as raw,
                    regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as dig)
  select case
    when dig = '' then null
    when left(raw, 1) = '+' or left(raw, 2) = '00' then
      case when left(raw, 2) = '00' then '+' || substr(dig, 3) else '+' || dig end
    when length(dig) = 10 and left(dig, 1) between '2' and '9' then '+1' || dig
    when length(dig) = 11 and left(dig, 1) = '1' then '+' || dig
    else '+' || dig end
  from d;
$$;

create or replace function horsegpt.phone_hash(p_phone text)
returns text language sql immutable set search_path = '' as $$
  select case when horsegpt.phone_e164(p_phone) is null then null
              else encode(extensions.digest(substr(horsegpt.phone_e164(p_phone), 2), 'sha256'), 'hex') end;
$$;

create or replace function horsegpt.phone_valid(p_phone text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(horsegpt.phone_e164(p_phone) ~ '^\+[1-9][0-9]{7,14}$', false)
     and (left(horsegpt.phone_e164(p_phone), 2) <> '+1' or horsegpt.phone_e164(p_phone) ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$');
$$;

alter table horsegpt_lockbox.invite_contacts alter column email drop not null;
alter table horsegpt_lockbox.invite_contacts add column if not exists phone text;
alter table horsegpt_lockbox.invite_contacts drop constraint if exists invite_contacts_phone_check;
alter table horsegpt_lockbox.invite_contacts add constraint invite_contacts_phone_check
  check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$');
alter table horsegpt_lockbox.invite_contacts drop constraint if exists invite_contacts_email_or_phone;
alter table horsegpt_lockbox.invite_contacts add constraint invite_contacts_email_or_phone
  check (email is not null or phone is not null);

-- handle_new_user: LIVE definition (read 2026-12-16 ~05:45Z) with one change: phone_hash('+' || new.phone).
create or replace function horsegpt.handle_new_user()
 returns trigger language plpgsql security definer set search_path to '' as $function$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := v_meta ->> 'invite_code';
  v_age text := v_meta ->> 'age_group';
  v_inv horsegpt.invite_links%rowtype;
  v_adult boolean := coalesce((v_meta ->> 'is_18_plus')::boolean, false) or coalesce(v_meta ->> 'age_group', '') = '18_plus';
  v_birth date;
  v_adult_on date;
  v_link uuid;
  v_child horsegpt_lockbox.child_riders%rowtype;
begin
  if v_code is null or v_code = '' then
    raise exception 'HG_INVITE_REQUIRED: HorseGPT is invite-only' using errcode = 'P0001';
  end if;
  if v_age = 'under_13' then
    raise exception 'HG_UNDER_13: a parent or guardian sets up accounts for riders under 13' using errcode = 'P0001';
  end if;
  select * into v_inv from horsegpt.invite_links i where i.code = v_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = 'P0001';
  end if;
  if not ((v_inv.invitee_email_hash is not null and nullif(btrim(coalesce(new.email, '')), '') is not null
           and v_inv.invitee_email_hash = horsegpt.email_hash(new.email))
          or (v_inv.invitee_phone_hash is not null and nullif(btrim(coalesce(new.phone, '')), '') is not null
              and v_inv.invitee_phone_hash = horsegpt.phone_hash('+' || ltrim(new.phone, '+')))) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address or phone number' using errcode = 'P0001';
  end if;
  if not v_adult then
    begin
      v_birth := (v_meta ->> 'birth_date')::date;
    exception when others then
      v_birth := null;
    end;
    if v_birth is not null and v_birth > current_date then
      raise exception 'HG_AGE_CHECK: that birth date is in the future' using errcode = 'P0001';
    end if;
    if v_birth > current_date - interval '13 years' then
      raise exception 'HG_UNDER_13: riders under 13 join through a parent''s account' using errcode = 'P0001';
    end if;
    if v_birth > current_date - interval '18 years' then
      v_adult_on := (v_birth + interval '18 years')::date;
    end if;
  end if;
  insert into horsegpt.accounts (user_id, first_name, last_name, residence_state, is_18_plus, adult_on, invited_by, invite_id, age_group)
  values (new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
          nullif(upper(v_meta ->> 'residence_state'), ''),
          case when v_adult then true when v_birth is null then null else v_adult_on is null end,
          v_adult_on, v_inv.created_by, v_inv.id,
          case when v_age in ('13_17', '18_plus') then v_age end);
  update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_inv.id;
  insert into horsegpt_lockbox.links (user_id) values (new.id) returning link_id into v_link;

  if v_inv.team_profile_id is not null and v_inv.team_role is not null then
    insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
    values (v_inv.team_profile_id, new.id, v_inv.team_role, 'active', v_inv.created_by)
    on conflict (profile_id, user_id) do nothing;
  end if;

  select * into v_child from horsegpt_lockbox.child_riders c where c.release_invite_id = v_inv.id and c.moved_at is null;
  if found then
    perform set_config('horsegpt.allow_page_admin', 'on', true);
    perform set_config('horsegpt.change_reason', 'child rider moved to own account', true);
    update horsegpt.profiles set owner_id = new.id, photo_path = null,
           is_minor = (v_adult_on is not null), name = case when v_adult_on is null
             then left(v_child.first_name || ' ' || v_child.last_name, 120) else name end
     where id = v_child.profile_id;
    perform set_config('horsegpt.change_reason', '', true);
    perform set_config('horsegpt.allow_page_admin', 'off', true);
    update horsegpt_lockbox.child_riders set moved_to_user = new.id, moved_at = now() where id = v_child.id;
    update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'moved_to_own_account'
     where child_id = v_child.id and ended_at is null;
    if v_adult_on is not null then
      insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
      values (v_child.guardian_link, v_link, now());
    end if;
  end if;

  if v_inv.created_by is not null then
    insert into horsegpt.follows (follower, target_kind, target_id, source)
    values (new.id, 'member', v_inv.created_by, 'inviter') on conflict do nothing;
    perform horsegpt.notify(v_inv.created_by, 'invites', 'invite_joined', 'Someone you invited joined HorseGPT',
                            null, '/members/' || (select member_no from horsegpt.accounts where user_id = new.id),
                            new.id, 'member', new.id);
  end if;
  return new;
end $function$;

-- Invite by cell number. Same 25-a-day limit as email invites (counts both kinds).
create or replace function horsegpt.create_phone_invite(p_phone text, p_label text default null, p_channel text default 'text')
returns table(id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_phone text := horsegpt.phone_e164(p_phone); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= 25 then
    raise exception 'HG_INVITE_LIMIT: 25 invites a day; try again tomorrow' using errcode = '54000';
  end if;
  if not horsegpt.phone_valid(p_phone) then
    raise exception 'HG_BAD_PHONE: type the cell number of the person you are inviting, with area code' using errcode = '22023';
  end if;
  if horsegpt.is_admin()
     and exists (select 1 from auth.users u where u.phone = substr(v_phone, 2)) then
    raise exception 'HG_ALREADY_MEMBER: that number already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_phone_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.phone_hash(v_phone),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other', 'share') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, phone) values (v_id, v_phone);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $$;

-- Signed-out: does this number match the invite? (20 per IP and 10 per invite every 10 minutes.)
create or replace function horsegpt.invite_phone_ok(p_code text, p_phone text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ip_ok boolean := horsegpt_lockbox.rate_ok('invite_phone_ok:ip', horsegpt_lockbox.client_ip(), 20, interval '10 minutes');
        v_code_ok boolean := horsegpt_lockbox.rate_ok('invite_phone_ok:code', coalesce(p_code, ''), 10, interval '10 minutes');
begin
  if not (v_ip_ok and v_code_ok) then return false; end if;
  if not horsegpt.phone_valid(p_phone) then return false; end if;
  return horsegpt.invite_status(p_code) = 'ok'
     and exists (select 1 from horsegpt.invite_links i
                 where i.code = p_code and i.invitee_phone_hash = horsegpt.phone_hash(p_phone));
end $$;

-- Signed-out: last 2 digits of the invited number, so the screen can say "sent to the number ending 34".
create or replace function horsegpt.invite_phone_hint(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_phone text;
begin
  if not horsegpt_lockbox.rate_ok('invite_phone_hint:ip', horsegpt_lockbox.client_ip(), 30, interval '10 minutes') then
    return null;
  end if;
  if horsegpt.invite_status(p_code) <> 'ok' then return null; end if;
  select c.phone into v_phone from horsegpt.invite_links i join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
   where i.code = p_code;
  if v_phone is null then return null; end if;
  return right(v_phone, 2);
end $$;

-- Signed-out: the invite was used by an account on THIS number that never typed its code.
-- The screen then re-sends the code instead of saying "used". Nothing else is revealed.
create or replace function horsegpt.invite_phone_resume_ok(p_code text, p_phone text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ip_ok boolean := horsegpt_lockbox.rate_ok('invite_phone_resume:ip', horsegpt_lockbox.client_ip(), 20, interval '10 minutes');
        v_code_ok boolean := horsegpt_lockbox.rate_ok('invite_phone_resume:code', coalesce(p_code, ''), 10, interval '10 minutes');
begin
  if not (v_ip_ok and v_code_ok) or not horsegpt.phone_valid(p_phone) then return false; end if;
  return exists (
    select 1 from horsegpt.invite_links i join auth.users u on u.id = i.used_by
     where i.code = p_code and i.revoked_at is null and i.used_at > now() - interval '30 days'
       and i.invitee_phone_hash = horsegpt.phone_hash(p_phone)
       and u.phone = substr(horsegpt.phone_e164(p_phone), 2)
       and u.phone_confirmed_at is null);
end $$;

-- Lists show the number when the invite has no email (same columns, so screens keep working).
create or replace function horsegpt.my_invites()
 returns table(id uuid, code text, email text, label text, channel text, created_at timestamptz, sent_at timestamptz,
               opened_at timestamptz, used_at timestamptz, revoked_at timestamptz, expires_at timestamptz, status text)
 language sql stable security definer set search_path to '' as $function$
  select i.id, i.code, coalesce(c.email, c.phone), i.label, i.channel, i.created_at, i.sent_at, i.opened_at, i.used_at, i.revoked_at,
         i.expires_at, horsegpt.invite_status(i.code)
  from horsegpt.invite_links i left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
  where i.created_by = (select auth.uid()) and horsegpt.is_member()
  order by i.created_at desc limit 500;
$function$;

create or replace function horsegpt.invite_list(p_search text default null)
 returns table(id uuid, code text, email text, label text, channel text, inviter_id uuid, inviter_name text, created_at timestamptz,
               sent_at timestamptz, opened_at timestamptz, used_at timestamptz, used_by uuid, revoked_at timestamptz,
               expires_at timestamptz, status text)
 language plpgsql stable security definer set search_path to '' as $function$
declare v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see all invite links' using errcode = '42501';
  end if;
  return query
    select i.id, i.code, coalesce(c.email, c.phone), i.label, i.channel, i.created_by,
           case when a.user_id is null then 'Setup' else a.first_name || ' ' || a.last_name end,
           i.created_at, i.sent_at, i.opened_at, i.used_at, i.used_by, i.revoked_at, i.expires_at,
           horsegpt.invite_status(i.code)
    from horsegpt.invite_links i
    left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
    left join horsegpt.accounts a on a.user_id = i.created_by
    left join horsegpt.accounts j on j.user_id = i.used_by
    where v_q is null
       or position(v_q in lower(coalesce(c.email, ''))) > 0
       or (c.phone is not null and length(regexp_replace(v_q, '[^0-9]', '', 'g')) >= 4
           and position(regexp_replace(v_q, '[^0-9]', '', 'g') in c.phone) > 0)
       or position(v_q in lower(coalesce(i.label, ''))) > 0
       or position(v_q in lower(i.code)) > 0
       or position(v_q in lower(coalesce(a.first_name || ' ' || a.last_name, ''))) > 0
       or position(v_q in lower(coalesce(j.first_name || ' ' || j.last_name, ''))) > 0
       or ltrim(v_q, '#') = a.member_no::text
       or ltrim(v_q, '#') = j.member_no::text
    order by i.created_at desc limit 5000;
end $function$;

create or replace function horsegpt.invite_resend(p_id uuid)
 returns table(id uuid, code text, expires_at timestamptz)
 language plpgsql security definer set search_path to '' as $function$
declare v_old horsegpt.invite_links%rowtype; v_email text; v_phone text; v_note text; v_new record;
begin
  select * into v_old from horsegpt.invite_links i where i.id = p_id;
  if not found or v_old.created_by is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  if v_old.used_at is not null then raise exception 'HG_INVITE_USED: this person already joined' using errcode = '22023'; end if;
  if v_old.revoked_at is null and v_old.expires_at >= now() then
    raise exception 'HG_INVITE_LIVE: this invite still works' using errcode = '22023';
  end if;
  select c.email, c.phone, c.note into v_email, v_phone, v_note from horsegpt_lockbox.invite_contacts c where c.invite_id = p_id;
  if v_email is not null then
    select * into v_new from horsegpt.create_invite(v_email, v_old.label, v_old.channel);
  else
    select * into v_new from horsegpt.create_phone_invite(v_phone, v_old.label, v_old.channel);
  end if;
  update horsegpt.invite_links set team_profile_id = v_old.team_profile_id, team_role = v_old.team_role
   where horsegpt.invite_links.id = v_new.id;
  update horsegpt_lockbox.invite_contacts set note = v_note where invite_id = v_new.id;
  return query select v_new.id, v_new.code, v_new.expires_at;
end $function$;

-- Grants: members make phone invites; the three join checks are the only new signed-out functions.
revoke all on function horsegpt.phone_e164(text), horsegpt.phone_valid(text) from public, anon;
grant execute on function horsegpt.phone_e164(text), horsegpt.phone_valid(text) to authenticated;
revoke all on function horsegpt.create_phone_invite(text, text, text) from public, anon;
grant execute on function horsegpt.create_phone_invite(text, text, text) to authenticated;
revoke all on function horsegpt.invite_phone_ok(text, text), horsegpt.invite_phone_hint(text), horsegpt.invite_phone_resume_ok(text, text) from public;
grant execute on function horsegpt.invite_phone_ok(text, text), horsegpt.invite_phone_hint(text), horsegpt.invite_phone_resume_ok(text, text) to anon, authenticated;
