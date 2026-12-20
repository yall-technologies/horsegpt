-- Day-1 handle_new_user: reusable @username joins, waitlist house codes, age_group 13_17/18_plus, username claim.
-- Additive replace of the sign-up trigger body. Undo restores the prior body.

create or replace function horsegpt.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_code text := v_meta ->> 'invite_code';
  v_age text := v_meta ->> 'age_group';
  v_user text := nullif(btrim(coalesce(v_meta ->> 'username', '')), '');
  v_inv horsegpt.invite_links%rowtype;
  v_adult boolean := coalesce((v_meta ->> 'is_18_plus')::boolean, false) or coalesce(v_meta ->> 'age_group', '') = '18_plus';
  v_birth date;
  v_adult_on date;
  v_link uuid;
  v_child horsegpt_lockbox.child_riders%rowtype;
  v_reuse boolean := false;
  v_inviter uuid;
  v_invite_id uuid;
begin
  if v_code is null or v_code = '' then
    raise exception 'HG_INVITE_REQUIRED: HorseGPT is invite-only' using errcode = 'P0001';
  end if;
  if v_age = 'under_13' then
    raise exception 'HG_UNDER_13: a parent or guardian sets up accounts for riders under 13' using errcode = 'P0001';
  end if;
  if v_age is not null and v_age not in ('13_17', '18_plus') then
    raise exception 'HG_AGE_CHECK: pick 13 to 17 or 18 and older' using errcode = 'P0001';
  end if;
  if v_user is not null and v_user !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'HG_BAD_VALUE: username' using errcode = '22023';
  end if;

  if left(v_code, 1) = '@' then
    select a.user_id into v_inviter from horsegpt.accounts a
     where a.username = substr(v_code, 2) and a.status = 'active';
    if v_inviter is null then
      raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = 'P0001';
    end if;
    v_reuse := true;
  elsif exists (select 1 from horsegpt.invite_waitlist w where w.house_code = v_code and w.status in ('waiting', 'invited')) then
    v_reuse := true;
    update horsegpt.invite_waitlist set status = 'joined' where house_code = v_code;
  else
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
    v_inviter := v_inv.created_by;
    v_invite_id := v_inv.id;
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

  insert into horsegpt.accounts (
    user_id, first_name, last_name, residence_state, is_18_plus, adult_on, invited_by, invite_id, age_group, username,
    sms_transactional_consent_at, sms_marketing_consent_at, sms_consent_version
  ) values (
    new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
    nullif(upper(v_meta ->> 'residence_state'), ''),
    case when v_adult then true when v_birth is null then null else v_adult_on is null end,
    v_adult_on, v_inviter, v_invite_id,
    case when v_age in ('13_17', '18_plus') then v_age end,
    v_user,
    case when coalesce((v_meta ->> 'sms_transactional')::boolean, false) then now() end,
    case when coalesce((v_meta ->> 'sms_marketing')::boolean, false) then now() end,
    nullif(v_meta ->> 'sms_consent_version', '')
  );

  if not v_reuse and v_invite_id is not null then
    update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_invite_id;
  end if;
  insert into horsegpt_lockbox.links (user_id) values (new.id) returning link_id into v_link;

  if not v_reuse and v_inv.team_profile_id is not null and v_inv.team_role is not null then
    insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
    values (v_inv.team_profile_id, new.id, v_inv.team_role, 'active', v_inv.created_by)
    on conflict (profile_id, user_id) do nothing;
  end if;

  if not v_reuse and v_invite_id is not null then
    select * into v_child from horsegpt_lockbox.child_riders c where c.release_invite_id = v_invite_id and c.moved_at is null;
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
  end if;

  if v_inviter is not null then
    insert into horsegpt.follows (follower, target_kind, target_id, source)
    values (new.id, 'member', v_inviter, 'inviter') on conflict do nothing;
    perform horsegpt.notify(v_inviter, 'invites', 'invite_joined', 'Someone you invited joined HorseGPT',
                            null, '/members/' || (select member_no from horsegpt.accounts where user_id = new.id),
                            new.id, 'member', new.id);
  end if;
  return new;
end $$;

revoke all on function horsegpt.handle_new_user() from public, anon, authenticated;
grant execute on function horsegpt.handle_new_user() to supabase_auth_admin;
