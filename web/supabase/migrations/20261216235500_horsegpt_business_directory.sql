-- HorseGPT: business directory pages, "claim this business", riders and horses linked to businesses (2026-12-16).
-- Target: Supabase project "HorseGPT APP", schema horsegpt only. Touches nothing in fleet_ops, mail or public.
-- Pairs with supabase/registry/20261216_horsegpt_business_directory.sql (the read-only directory in yalls-backend).
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   * The 77,413 businesses stay in the other database (yalls-backend). Only public facts are served from there:
--     business name, type, town, state, website, disciplines. Phones and emails are never copied here.
--   * A HorseGPT page for a business is made only when someone needs it: when a member ties a horse or themselves to
--     the business, or claims it. That page starts "unclaimed", held by the HorseGPT admin account, and nobody can edit
--     it until its real owner claims it.
--   * Claim this business: the member signs in with a phone number checked by a text code. If that phone is one of
--     the business's listed numbers (and the listing has 3 numbers or fewer), the claim is approved at once. Otherwise
--     the claim waits for a HorseGPT admin. The phone number on file is never shown to anyone.
--   * Claim invites: an admin can make a one-time "claim this business" link for one business (good for 30 days).
--     Nothing is sent by this file; sending invites waits on Kinnon's consent plan (item 3).
--   * Riders link themselves to a business ("I ride for / train with / board at / work for"). The link stays
--     "waiting" until the business's owner says yes. Only counts of confirmed links show on the business page, never
--     names. Horses tie to a business through the existing horse ties (lives at, trainer, breeder...).
--
-- UNDO (run as the database owner; removes everything this file adds):
--   drop function if exists horsegpt.service_directory_page(text, text, text, text, text, text, text[]);
--   drop function if exists horsegpt.service_directory_claim(uuid, uuid, boolean, integer, text);
--   drop function if exists horsegpt.service_directory_invite_listing(text);
--   drop function if exists horsegpt.admin_directory_invite(text, text);
--   drop function if exists horsegpt.directory_pages_for(text[]);
--   drop function if exists horsegpt.business_link_add(uuid, text);
--   drop function if exists horsegpt.business_link_remove(uuid);
--   drop function if exists horsegpt.business_link_respond(uuid, boolean);
--   drop function if exists horsegpt.business_link_summary(uuid);
--   drop function if exists horsegpt.directory_holder();
--   drop table if exists horsegpt.business_links, horsegpt.directory_claim_invites;
--   drop trigger if exists profiles_guard_directory_ref on horsegpt.profiles;
--   drop function if exists horsegpt.guard_directory_ref();
--   alter table horsegpt.profiles drop column if exists directory_ref;

-- ---------------------------------------------------------------------------------------------------------
-- 1. Profiles: which directory listing a page came from (null for every page members make themselves)
-- ---------------------------------------------------------------------------------------------------------
alter table horsegpt.profiles
  add column directory_ref text unique check (directory_ref is null or char_length(directory_ref) between 1 and 80);

create function horsegpt.guard_directory_ref()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.directory_ref is not null
      or tg_op = 'UPDATE' and new.directory_ref is distinct from old.directory_ref)
     and coalesce(current_setting('horsegpt.allow_page_admin', true), 'off') <> 'on' then
    raise exception 'Only the directory can set that' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard_directory_ref before insert or update on horsegpt.profiles
  for each row execute function horsegpt.guard_directory_ref();

-- Who holds unclaimed directory pages: the first HorseGPT admin (admin@yallsai.com today).
create function horsegpt.directory_holder()
returns uuid language sql stable security definer set search_path = '' as $$
  select a.user_id from horsegpt.admins a order by a.added_at, a.user_id limit 1;
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 2. Make (or find) the page for one listing. Server only: the HorseGPT server reads the listing from the
--    directory with its key first, so members can never invent a listing or change its facts.
-- ---------------------------------------------------------------------------------------------------------
create function horsegpt.service_directory_page(p_listing text, p_kind text, p_name text, p_city text, p_state text,
  p_website text, p_disciplines text[] default '{}')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_holder uuid := horsegpt.directory_holder(); v_name text := left(btrim(coalesce(p_name, '')), 120);
begin
  if char_length(coalesce(p_listing, '')) not between 1 and 80 then raise exception 'HG_BAD_LISTING' using errcode = '22023'; end if;
  select p.id into v_id from horsegpt.profiles p where p.directory_ref = p_listing;
  if v_id is not null then return v_id; end if;
  if v_holder is null then raise exception 'HG_NO_ADMIN: no admin account to hold directory pages' using errcode = '55000'; end if;
  if p_kind not in ('farm', 'business', 'trainer', 'organization', 'event') then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 then raise exception 'HG_BAD_NAME' using errcode = '22023'; end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  perform set_config('horsegpt.change_reason', 'made from the business directory', true);
  insert into horsegpt.profiles (kind, slug, name, owner_id, city, state, website, disciplines, directory_ref, visibility)
  values (p_kind::horsegpt.profile_kind,
          'biz-' || encode(extensions.gen_random_bytes(6), 'hex'),
          v_name, v_holder,
          nullif(left(btrim(coalesce(p_city, '')), 80), ''),
          case when upper(btrim(coalesce(p_state, ''))) ~ '^[A-Z]{2}$' then upper(btrim(p_state)) end,
          case when p_website ~ '^https://[^ ]+$' then left(p_website, 300) end,
          coalesce((select array_agg(d) from (select left(d, 40) d from unnest(coalesce(p_disciplines, '{}')) d limit 12) x), '{}'),
          p_listing, 'members')
  on conflict (directory_ref) do nothing
  returning id into v_id;
  if v_id is null then
    select p.id into v_id from horsegpt.profiles p where p.directory_ref = p_listing;
  else
    update horsegpt.profiles set claim_status = 'unclaimed' where id = v_id;
  end if;
  perform set_config('horsegpt.change_reason', '', true);
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return v_id;
end $$;

-- Which listings already have a HorseGPT page (for the directory list: claimed badge, link to the page).
create function horsegpt.directory_pages_for(p_refs text[])
returns table (directory_ref text, slug text, claim_status text)
language sql stable security definer set search_path = '' as $$
  select p.directory_ref, p.slug, p.claim_status from horsegpt.profiles p
  where horsegpt.is_member() and p.directory_ref = any (p_refs[1:100]) and p.hidden_at is null and p.visibility = 'members';
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 3. Claim invites (made by an admin; one use; 30 days). Only the hash of the code is kept.
-- ---------------------------------------------------------------------------------------------------------
create table horsegpt.directory_claim_invites (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  listing_id text not null check (char_length(listing_id) between 1 and 80),
  channel text not null default 'copy' check (channel in ('copy', 'text', 'email')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
create index directory_claim_invites_listing_idx on horsegpt.directory_claim_invites (listing_id);
create index directory_claim_invites_created_by_idx on horsegpt.directory_claim_invites (created_by);
create index directory_claim_invites_used_by_idx on horsegpt.directory_claim_invites (used_by);
alter table horsegpt.directory_claim_invites enable row level security;
alter table horsegpt.directory_claim_invites force row level security;
revoke all on horsegpt.directory_claim_invites from anon, authenticated;
grant select on horsegpt.directory_claim_invites to authenticated;
create policy directory_claim_invites_admin_read on horsegpt.directory_claim_invites for select to authenticated
  using (horsegpt.is_admin());

-- Admin: make a claim link for one listing. Returns the code once; it is not stored.
create function horsegpt.admin_directory_invite(p_listing text, p_channel text default 'copy')
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_code text := encode(extensions.gen_random_bytes(18), 'hex');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can make claim links' using errcode = '42501'; end if;
  if char_length(coalesce(p_listing, '')) not between 1 and 80 then raise exception 'HG_BAD_LISTING' using errcode = '22023'; end if;
  insert into horsegpt.directory_claim_invites (token_hash, listing_id, channel, created_by)
  values (encode(extensions.digest(v_code, 'sha256'), 'hex'), p_listing,
          case when p_channel in ('copy', 'text', 'email') then p_channel else 'copy' end, (select auth.uid()));
  return v_code;
end $$;

-- Server: which listing a claim code is for (null when unknown, used or expired).
create function horsegpt.service_directory_invite_listing(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select i.listing_id from horsegpt.directory_claim_invites i
  where i.token_hash = encode(extensions.digest(coalesce(p_code, ''), 'sha256'), 'hex')
    and i.used_at is null and i.expires_at > now();
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 4. Claim a directory page. Server only. The server passes the result of the yes/no phone check it ran against
--    the directory with the member's VERIFIED phone (read from the sign-in system, never typed by the member).
--    Returns 'approved' (owner now) or 'pending' (waiting for an admin).
-- ---------------------------------------------------------------------------------------------------------
create function horsegpt.service_directory_claim(p_user uuid, p_page uuid, p_phone_matched boolean,
  p_numbers_on_file integer, p_code text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_page horsegpt.profiles%rowtype; v_claim uuid; v_phone_ok boolean; v_invite uuid; v_note text;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user) then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  v_phone_ok := exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null);
  if not v_phone_ok then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.page_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_CLAIM_LIMIT: 5 claims a day; try again tomorrow' using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page for update;
  if not found or v_page.directory_ref is null or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this business already has an owner; ask to be added instead' using errcode = '22023';
  end if;
  if p_code is not null then
    update horsegpt.directory_claim_invites i set used_at = now(), used_by = p_user
     where i.token_hash = encode(extensions.digest(p_code, 'sha256'), 'hex') and i.listing_id = v_page.directory_ref
       and i.used_at is null and i.expires_at > now()
    returning i.id into v_invite;
  end if;
  v_note := case when p_phone_matched then 'Verified phone matches one of ' || coalesce(p_numbers_on_file, 0) || ' listed number(s)'
                 else 'Verified phone is not a listed number' end
            || case when v_invite is not null then '; came from a claim invite' else '' end;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note)
  values (p_page, p_user, 'public_phone', v_note)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_claim;
  if v_claim is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this business' using errcode = '23505';
  end if;
  if coalesce(p_phone_matched, false) and coalesce(p_numbers_on_file, 0) between 1 and 3 then
    perform horsegpt.approve_claim_internal(v_claim, false, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return 'pending';
end $$;

-- ---------------------------------------------------------------------------------------------------------
-- 5. Riders linked to a business. Every link needs the business's yes (no owner yet = it waits).
-- ---------------------------------------------------------------------------------------------------------
create table horsegpt.business_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('rides_for', 'trains_with', 'boards_at', 'works_for', 'customer', 'other')),
  status text not null default 'pending' check (status in ('pending', 'active', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  responded_by uuid references auth.users (id) on delete set null,
  unique (profile_id, user_id, role)
);
create index business_links_user_idx on horsegpt.business_links (user_id);
create index business_links_profile_idx on horsegpt.business_links (profile_id, status);
create index business_links_responded_by_idx on horsegpt.business_links (responded_by);
alter table horsegpt.business_links enable row level security;
alter table horsegpt.business_links force row level security;
revoke all on horsegpt.business_links from anon, authenticated;
grant select on horsegpt.business_links to authenticated;
-- read: your own links; the owner (or delegate) of a CLAIMED business page; admins
create policy business_links_select on horsegpt.business_links for select to authenticated
  using (user_id = (select auth.uid())
         or horsegpt.is_admin()
         or exists (select 1 from horsegpt.profiles p where p.id = profile_id and p.claim_status in ('claimed', 'verified')
                    and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id))));

create function horsegpt.business_link_add(p_page uuid, p_role text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role not in ('rides_for', 'trains_with', 'boards_at', 'works_for', 'customer', 'other') then
    raise exception 'HG_BAD_ROLE' using errcode = '22023';
  end if;
  if not horsegpt.can_view_profile(p_page) then raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.business_links l where l.user_id = (select auth.uid())
       and l.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_LIMIT: 50 links a day' using errcode = '54000';
  end if;
  insert into horsegpt.business_links (profile_id, user_id, role)
  values (p_page, (select auth.uid()), p_role)
  on conflict (profile_id, user_id, role) do nothing
  returning id into v_id;
  if v_id is null then
    select l.id into v_id from horsegpt.business_links l
    where l.profile_id = p_page and l.user_id = (select auth.uid()) and l.role = p_role;
  end if;
  return v_id;
end $$;

create function horsegpt.business_link_remove(p_link uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt.business_links l where l.id = p_link and l.user_id = (select auth.uid());
$$;

create function horsegpt.business_link_respond(p_link uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_ok boolean;
begin
  select exists (select 1 from horsegpt.business_links l join horsegpt.profiles p on p.id = l.profile_id
                 where l.id = p_link and p.claim_status in ('claimed', 'verified')
                   and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id)))
    into v_ok;
  if not coalesce(v_ok, false) then raise exception 'HG_NOT_ALLOWED: only the business''s owner can answer' using errcode = '42501'; end if;
  update horsegpt.business_links set status = case when p_accept then 'active' else 'declined' end,
         responded_at = now(), responded_by = (select auth.uid())
   where id = p_link;
  return case when p_accept then 'active' else 'declined' end;
end $$;

-- What a business page shows about its links: counts of confirmed links by role, plus the viewer's own links.
create function horsegpt.business_link_summary(p_page uuid)
returns table (role text, confirmed bigint, mine_status text, mine_id uuid)
language sql stable security definer set search_path = '' as $$
  select r.role,
         (select count(*) from horsegpt.business_links l join horsegpt.accounts a on a.user_id = l.user_id
           where l.profile_id = p_page and l.role = r.role and l.status = 'active' and horsegpt.account_active(l.user_id)),
         (select l.status from horsegpt.business_links l where l.profile_id = p_page and l.role = r.role and l.user_id = (select auth.uid())),
         (select l.id from horsegpt.business_links l where l.profile_id = p_page and l.role = r.role and l.user_id = (select auth.uid()))
  from (values ('rides_for'), ('trains_with'), ('boards_at'), ('works_for'), ('customer'), ('other')) r(role)
  where horsegpt.is_member() and horsegpt.can_view_profile(p_page);
$$;

-- ---------------------------------------------------------------------------------------------------------
-- 6. Who can run what. Members: the link functions and the page lookup. Server only: page making, claims, codes.
--    Safety epilogue: RLS forced on both new tables; anon gets nothing.
-- ---------------------------------------------------------------------------------------------------------
revoke all on function horsegpt.guard_directory_ref(), horsegpt.directory_holder(),
  horsegpt.service_directory_page(text, text, text, text, text, text, text[]),
  horsegpt.service_directory_claim(uuid, uuid, boolean, integer, text),
  horsegpt.service_directory_invite_listing(text), horsegpt.admin_directory_invite(text, text),
  horsegpt.directory_pages_for(text[]), horsegpt.business_link_add(uuid, text), horsegpt.business_link_remove(uuid),
  horsegpt.business_link_respond(uuid, boolean), horsegpt.business_link_summary(uuid)
  from public, anon, authenticated;
grant execute on function horsegpt.service_directory_page(text, text, text, text, text, text, text[]),
  horsegpt.service_directory_claim(uuid, uuid, boolean, integer, text),
  horsegpt.service_directory_invite_listing(text) to service_role;
grant execute on function horsegpt.admin_directory_invite(text, text), horsegpt.directory_pages_for(text[]),
  horsegpt.business_link_add(uuid, text), horsegpt.business_link_remove(uuid),
  horsegpt.business_link_respond(uuid, boolean), horsegpt.business_link_summary(uuid) to authenticated;
alter table horsegpt.directory_claim_invites force row level security;
alter table horsegpt.business_links force row level security;
