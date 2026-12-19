-- HELD, NOT APPLIED. Google and Apple sign-up from an invite (oauth_invites).
-- This is the unchanged content of migrations_archive_20261217/20261216350000_horsegpt_oauth_invites.sql,
-- which was written Dec 16 but never applied to live (checked Dec 19: horsegpt_lockbox.oauth_invite_claims
-- and horsegpt.oauth_invite_claim do not exist on live). It waits for Kinnon's go by name.
-- When he says go, it moves into migrations/ with the next free number after the starting file, goes
-- through the normal pull request and pipeline, and its undo is
-- undo/UNDO_20261216350000_horsegpt_oauth_invites.sql.
--
-- Google and Apple sign-in, still invite-only.
-- A new account made through Google or Apple carries no invite code, so the sign-up gate (horsegpt.handle_new_user,
-- AFTER INSERT on auth.users) would refuse it. Before the member leaves for Google/Apple, the join page records a
-- short-lived claim: invite code + the invite's email + the answers from the join form. When Supabase then inserts the
-- new auth user, a BEFORE INSERT trigger copies that claim into the new user's metadata, but only if the Google/Apple
-- account's email is the invite's email. Everything else (used, expired, wrong email, under 13) is still decided by
-- handle_new_user. Existing members signing in with Google/Apple are not new users, so nothing here runs for them.
-- Undo: drop trigger horsegpt_a_oauth_invite on auth.users; drop function horsegpt.oauth_invite_fill();
--       drop function horsegpt.oauth_invite_claim(text,text,text,text,text,text); drop table horsegpt_lockbox.oauth_invite_claims;

create table if not exists horsegpt_lockbox.oauth_invite_claims (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null,
  email_hash text not null,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  residence_state text check (residence_state ~ '^[A-Z]{2}$'),
  age_group text not null check (age_group in ('13_17', '18_plus')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '20 minutes'
);
create index if not exists oauth_invite_claims_email on horsegpt_lockbox.oauth_invite_claims (email_hash, expires_at desc);
alter table horsegpt_lockbox.oauth_invite_claims enable row level security;
alter table horsegpt_lockbox.oauth_invite_claims force row level security;
revoke all on horsegpt_lockbox.oauth_invite_claims from public, anon, authenticated;

-- Called by the signed-out join page just before it sends the person to Google or Apple.
create or replace function horsegpt.oauth_invite_claim(p_code text, p_email text, p_first text, p_last text, p_state text, p_age text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_hash text := horsegpt.email_hash(coalesce(p_email, ''));
begin
  if p_age is null or p_age not in ('13_17', '18_plus') then return false; end if;
  if not horsegpt.invite_email_ok(p_code, p_email) then return false; end if;
  -- at most 5 open claims per invite (stops someone hammering one link)
  if (select count(*) from horsegpt_lockbox.oauth_invite_claims c where c.invite_code = p_code and c.expires_at > now()) >= 5 then
    return false;
  end if;
  delete from horsegpt_lockbox.oauth_invite_claims c where c.expires_at < now() - interval '1 day';
  insert into horsegpt_lockbox.oauth_invite_claims (invite_code, email_hash, first_name, last_name, residence_state, age_group)
  values (p_code, v_hash, left(btrim(p_first), 60), left(btrim(p_last), 60), nullif(upper(btrim(coalesce(p_state, ''))), ''), p_age);
  return true;
end $$;
revoke all on function horsegpt.oauth_invite_claim(text, text, text, text, text, text) from public;
grant execute on function horsegpt.oauth_invite_claim(text, text, text, text, text, text) to anon, authenticated;

create or replace function horsegpt.oauth_invite_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_claim horsegpt_lockbox.oauth_invite_claims%rowtype;
begin
  if coalesce(v_meta ->> 'invite_code', '') <> '' or new.email is null then
    return new;
  end if;
  select * into v_claim from horsegpt_lockbox.oauth_invite_claims c
   where c.email_hash = horsegpt.email_hash(new.email) and c.expires_at > now()
   order by c.created_at desc limit 1;
  if not found then
    return new; -- no claim: handle_new_user refuses it (invite-only)
  end if;
  new.raw_user_meta_data := v_meta || jsonb_build_object(
    'invite_code', v_claim.invite_code, 'first_name', v_claim.first_name, 'last_name', v_claim.last_name,
    'residence_state', v_claim.residence_state, 'age_group', v_claim.age_group, 'signed_up_with', 'oauth');
  delete from horsegpt_lockbox.oauth_invite_claims c where c.email_hash = v_claim.email_hash;
  return new;
end $$;
revoke all on function horsegpt.oauth_invite_fill() from public, anon, authenticated;

drop trigger if exists horsegpt_a_oauth_invite on auth.users;
create trigger horsegpt_a_oauth_invite before insert on auth.users
  for each row execute function horsegpt.oauth_invite_fill();
