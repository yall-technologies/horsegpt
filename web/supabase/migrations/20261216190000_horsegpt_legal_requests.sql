-- From the legal pages thread (branch claude/project-thread-feau2y 31132e5). Applied after the Dec 15 backup
-- (Drive 12-B5oz3Pu_BcDO55pDVzmUnjOLSPDqwT) and Kinnon's go (Dec 16 02:12Z).
-- handle_new_user below = the LIVE version (profiles_social + no-age-required fix) plus the legal thread's two
-- additions: refuse age_group 'under_13', and write accounts.age_group. Merged so neither side's changes are lost.
-- Undo: UNDO_20261216190000_horsegpt_legal_requests.sql
--
-- What it does:
-- 1. horsegpt.legal_requests: privacy/data requests, copyright notices, record corrections and parent
--    account requests sent from the public /legal forms. Row security forced; nobody can read rows
--    except HorseGPT admins. Anyone (signed in or not) can only add rows, through one checked function.
-- 2. horsegpt.accounts.age_group: the sign-up age group (13_17 or 18_plus). Under-13 sign-ups never reach
--    the database (the app stops them and points to a parent).

create table if not exists horsegpt.legal_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('privacy', 'copyright', 'correction', 'parent')),
  email text not null check (length(email) between 3 and 200),
  payload jsonb not null check (pg_column_size(payload) < 16000),
  status text not null default 'new' check (status in ('new', 'confirmed', 'in_review', 'done', 'refused', 'spam')),
  submitted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  admin_note text
);
create index if not exists legal_requests_email_day on horsegpt.legal_requests (lower(email), created_at);
alter table horsegpt.legal_requests enable row level security;
alter table horsegpt.legal_requests force row level security;
revoke all on horsegpt.legal_requests from anon, authenticated;
grant select, update on horsegpt.legal_requests to authenticated;
create policy legal_requests_admin_read on horsegpt.legal_requests for select to authenticated
  using (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())));
create policy legal_requests_admin_update on horsegpt.legal_requests for update to authenticated
  using (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid())));

create or replace function horsegpt.submit_legal_request(p_kind text, p_email text, p_payload jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_recent int;
begin
  if p_kind not in ('privacy', 'copyright', 'correction', 'parent') then
    raise exception 'HG_LEGAL_KIND' using errcode = 'P0001';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then
    raise exception 'HG_LEGAL_EMAIL' using errcode = 'P0001';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) >= 16000 then
    raise exception 'HG_LEGAL_PAYLOAD' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from horsegpt.legal_requests
    where lower(email) = lower(p_email) and created_at > now() - interval '1 day';
  if v_recent >= 5 then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  insert into horsegpt.legal_requests (kind, email, payload, submitted_by)
  values (p_kind, lower(p_email), p_payload, auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke all on function horsegpt.submit_legal_request(text, text, jsonb) from public;
grant execute on function horsegpt.submit_legal_request(text, text, jsonb) to anon, authenticated;

-- 2. Age group on accounts, written by the sign-up trigger.
alter table horsegpt.accounts add column if not exists age_group text check (age_group in ('13_17', '18_plus'));
comment on column horsegpt.accounts.age_group is 'Sign-up answer: 13_17 or 18_plus. Under 13 never makes an account (parent-managed accounts instead).';

create or replace function horsegpt.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $function$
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
  if v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(new.email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = 'P0001';
  end if;
  if not v_adult then
    begin
      v_birth := (v_meta ->> 'birth_date')::date;
    exception when others then
      v_birth := null;
    end;
    -- No age answer is required (Kinnon: riders under 18 use HorseGPT; the sign-up screen asks no age).
    -- Only a birth date that is given is checked: a future date is refused, under 13 goes through a parent.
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

  -- team invite: join the page's team
  if v_inv.team_profile_id is not null and v_inv.team_role is not null then
    insert into horsegpt.org_members (profile_id, user_id, role, status, added_by)
    values (v_inv.team_profile_id, new.id, v_inv.team_role, 'active', v_inv.created_by)
    on conflict (profile_id, user_id) do nothing;
  end if;

  -- a parent's release invite: the child's rider page and history move to this account; the tie stays, dated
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

  -- pick: the new member starts out following their inviter (they can unfollow)
  if v_inv.created_by is not null then
    insert into horsegpt.follows (follower, target_kind, target_id, source)
    values (new.id, 'member', v_inv.created_by, 'inviter') on conflict do nothing;
    perform horsegpt.notify(v_inv.created_by, 'invites', 'invite_joined', 'Someone you invited joined HorseGPT',
                            null, '/members/' || (select member_no from horsegpt.accounts where user_id = new.id),
                            new.id, 'member', new.id);
  end if;
  return new;
end $function$;
