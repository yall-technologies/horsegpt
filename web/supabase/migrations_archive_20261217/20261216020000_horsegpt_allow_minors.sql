-- Riders under 18 use HorseGPT: remove the "18 or older" sign-up rule.
-- Changes only the age rule. The invite-only gate, the invite email match and everything else stay.
-- The youth rider-page rule (riders marked under 18 are shown by initials only) is unchanged.

-- 1. accounts no longer require an "18 or older" answer. The column stays (old rows keep their value),
--    but it is no longer required and no longer forced to true.
alter table horsegpt.accounts drop constraint if exists accounts_is_18_plus_check;
alter table horsegpt.accounts alter column is_18_plus drop not null;
comment on column horsegpt.accounts.is_18_plus is
  'Answer to the old "I am 18 or older" sign-up question. No longer asked or required (riders under 18 use HorseGPT).';

-- 2. Sign-up gate without the age check. Same as before otherwise: valid, unused, unexpired invite
--    for this email address, or the login is refused.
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
  insert into horsegpt.accounts (user_id, first_name, last_name, residence_state, is_18_plus, invited_by, invite_id)
  values (new.id, btrim(v_meta ->> 'first_name'), btrim(v_meta ->> 'last_name'),
          nullif(upper(v_meta ->> 'residence_state'), ''), null, v_inv.created_by, v_inv.id);
  update horsegpt.invite_links set used_by = new.id, used_at = now() where id = v_inv.id;
  insert into horsegpt_lockbox.links (user_id) values (new.id);
  return new;
end $$;

-- 3. The canned support reply that told people under 18 they could not join.
update horsegpt.support_replies
set title = 'Young riders',
    body = E'Hi,\n\nThanks for your interest in HorseGPT. Riders under 18 are welcome. Ask a member to send you a personal invite link for your email address.\n\nRider pages for young riders show initials only, never a full name.\n\nHorseGPT support'
where topic = 'under_18';
