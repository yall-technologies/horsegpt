-- UNDO 20261217093000_horsegpt_phone_first_v2: puts back the exact bodies that were live before it (read 2026-12-16 ~05:50Z).
-- Run as one transaction (psql -1). Unused phone-only invites are deleted first (their contacts can't fit the old email-only table).
drop function if exists horsegpt.invite_phone_resume_ok(text, text);
drop function if exists horsegpt.invite_phone_hint(text);
drop function if exists horsegpt.invite_phone_ok(text, text);
drop function if exists horsegpt.create_phone_invite(text, text, text);
CREATE OR REPLACE FUNCTION horsegpt.phone_hash(p_phone text)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$
  select case when nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '') is null then null
              else encode(extensions.digest(regexp_replace(p_phone, '[^0-9]', '', 'g'), 'sha256'), 'hex') end;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.my_invites()
 RETURNS TABLE(id uuid, code text, email text, label text, channel text, created_at timestamp with time zone, sent_at timestamp with time zone, opened_at timestamp with time zone, used_at timestamp with time zone, revoked_at timestamp with time zone, expires_at timestamp with time zone, status text)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  select i.id, i.code, c.email, i.label, i.channel, i.created_at, i.sent_at, i.opened_at, i.used_at, i.revoked_at,
         i.expires_at, horsegpt.invite_status(i.code)
  from horsegpt.invite_links i left join horsegpt_lockbox.invite_contacts c on c.invite_id = i.id
  where i.created_by = (select auth.uid()) and horsegpt.is_member()
  order by i.created_at desc limit 500;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.invite_list(p_search text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, code text, email text, label text, channel text, inviter_id uuid, inviter_name text, created_at timestamp with time zone, sent_at timestamp with time zone, opened_at timestamp with time zone, used_at timestamp with time zone, used_by uuid, revoked_at timestamp with time zone, expires_at timestamp with time zone, status text)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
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
    left join horsegpt.accounts j on j.user_id = i.used_by
    where v_q is null
       or position(v_q in lower(coalesce(c.email, ''))) > 0
       or position(v_q in lower(coalesce(i.label, ''))) > 0
       or position(v_q in lower(i.code)) > 0
       or position(v_q in lower(coalesce(a.first_name || ' ' || a.last_name, ''))) > 0
       or position(v_q in lower(coalesce(j.first_name || ' ' || j.last_name, ''))) > 0
       or ltrim(v_q, '#') = a.member_no::text
       or ltrim(v_q, '#') = j.member_no::text
    order by i.created_at desc limit 5000;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.invite_resend(p_id uuid)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare v_old horsegpt.invite_links%rowtype; v_email text; v_note text; v_new record;
begin
  select * into v_old from horsegpt.invite_links i where i.id = p_id;
  if not found or v_old.created_by is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Not your invite' using errcode = '42501';
  end if;
  if v_old.used_at is not null then raise exception 'HG_INVITE_USED: this person already joined' using errcode = '22023'; end if;
  if v_old.revoked_at is null and v_old.expires_at >= now() then
    raise exception 'HG_INVITE_LIVE: this invite still works' using errcode = '22023';
  end if;
  select c.email, c.note into v_email, v_note from horsegpt_lockbox.invite_contacts c where c.invite_id = p_id;
  select * into v_new from horsegpt.create_invite(v_email, v_old.label, v_old.channel);
  update horsegpt.invite_links set team_profile_id = v_old.team_profile_id, team_role = v_old.team_role
   where horsegpt.invite_links.id = v_new.id;
  update horsegpt_lockbox.invite_contacts set note = v_note where invite_id = v_new.id;
  return query select v_new.id, v_new.code, v_new.expires_at;
end $function$;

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
          or (v_inv.invitee_phone_hash is not null and v_inv.invitee_phone_hash = horsegpt.phone_hash(new.phone))) then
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

drop function if exists horsegpt.phone_valid(text);
drop function if exists horsegpt.phone_e164(text);
delete from horsegpt.invite_links i using horsegpt_lockbox.invite_contacts c
 where c.invite_id = i.id and c.email is null and i.used_at is null;
alter table horsegpt_lockbox.invite_contacts drop constraint if exists invite_contacts_email_or_phone;
alter table horsegpt_lockbox.invite_contacts drop constraint if exists invite_contacts_phone_check;
alter table horsegpt_lockbox.invite_contacts drop column if exists phone;
alter table horsegpt_lockbox.invite_contacts alter column email set not null;  -- fails if a used phone-only invite row remains; delete those contact rows first
