-- Applied LIVE 2026-12-16 05:10Z as migration version 20261216051028 (horsegpt_phone_signup). Renamed from 20261217090000 so it no longer shares a version with minor_commission_block.
-- Phone-first sign-up (Kinnon 2026-12-16 02:45Z): a verified cell phone (text code) can be the main ID, email optional.
-- Invites can be tied to a phone number instead of (or as well as) an email. One account per number is enforced by
-- Supabase itself (auth.users.phone is unique). handle_new_user = the LIVE definition (read 05:10Z Dec 16) with only the
-- invite-match block changed: the invite must match the new login's email OR its phone.
-- UNDO:
--   re-run handle_new_user from 20261216190000_horsegpt_legal_requests.sql (the live body before this file);
--   alter table horsegpt.invite_links drop constraint invite_links_email_or_phone,
--     alter column invitee_email_hash set not null, drop column invitee_phone_hash;   (only if no phone-only invites exist)
--   drop function horsegpt.phone_hash(text);

create or replace function horsegpt.phone_hash(p_phone text)
returns text language sql immutable set search_path = '' as $$
  select case when nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '') is null then null
              else encode(extensions.digest(regexp_replace(p_phone, '[^0-9]', '', 'g'), 'sha256'), 'hex') end;
$$;
revoke all on function horsegpt.phone_hash(text) from public, anon;
grant execute on function horsegpt.phone_hash(text) to authenticated, service_role;

alter table horsegpt.invite_links
  add column if not exists invitee_phone_hash text check (invitee_phone_hash is null or invitee_phone_hash ~ '^[0-9a-f]{64}$');
alter table horsegpt.invite_links alter column invitee_email_hash drop not null;
alter table horsegpt.invite_links add constraint invite_links_email_or_phone
  check (invitee_email_hash is not null or invitee_phone_hash is not null);
create index if not exists invite_links_phone_idx on horsegpt.invite_links (invitee_phone_hash) where invitee_phone_hash is not null;

create or replace function horsegpt.handle_new_user()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
