-- HorseGPT: claim a horse or person page built from public records (2026-12-16).
-- The horse and person pages (/horse/<slug>, /person/<slug>) come from the results database (yalls-backend,
-- horsegpt_read.ent_*). Until now "Claim" only filed a correction. This adds a real claim:
--   * A member claims a person page ("this is me") or a horse page (owner, breeder, trainer or rider).
--   * Proof: the HorseGPT server asks the results database whether the member's VERIFIED phone or confirmed
--     email matches a contact on file for that person (or the horse's owners/breeders). It only gets yes/no and a
--     count back, never the contacts. For a horse, a member who already holds the person page that the records list
--     as the horse's owner or breeder also counts as proof.
--   * Match (and 1-3 contacts on file, so a shared office line can't hand over a page) = approved at once.
--     Everything else waits in a review queue: a HorseGPT admin decides; for a horse that already has owners on
--     HorseGPT, those owners can also say yes or no (shared ownership rule: every new line needs a yes).
--   * Approved = the page links to the member's account (registry_links). Contact details are never shown on pages.
--   * Nothing is deleted: claims keep their decision, links are marked removed.
-- UNDO:
--   drop function if exists horsegpt.service_registry_claim(uuid, text, text, text, text, boolean, boolean, integer, text, text);
--   drop function if exists horsegpt.registry_page_state(text, text);
--   drop function if exists horsegpt.registry_decide_claim(uuid, text, text);
--   drop function if exists horsegpt.registry_withdraw_claim(uuid);
--   drop function if exists horsegpt.registry_leave(uuid);
--   drop function if exists horsegpt.registry_my_links();
--   drop function if exists horsegpt.admin_registry_claims(text);
--   drop function if exists horsegpt.registry_link_internal(uuid, uuid, text);
--   drop table if exists horsegpt.registry_links, horsegpt.registry_claims;

create table horsegpt.registry_claims (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('person', 'horse')),
  slug text not null check (slug ~ '^[a-f0-9]{12}$'),
  page_name text not null check (char_length(page_name) between 1 and 200),
  claimant uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('self', 'owner', 'breeder', 'trainer', 'rider')),
  proof_kind text not null check (proof_kind in ('phone_match', 'email_match', 'record_match', 'review')),
  proof_note text check (proof_note is null or char_length(proof_note) <= 1000),
  member_note text check (member_note is null or char_length(member_note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 500),
  created_at timestamptz not null default now(),
  check ((kind = 'person') = (role = 'self'))
);
create unique index registry_claims_one_pending on horsegpt.registry_claims (kind, slug, claimant) where status = 'pending';
create index registry_claims_page_idx on horsegpt.registry_claims (kind, slug, status);
create index registry_claims_claimant_idx on horsegpt.registry_claims (claimant, created_at desc);
create index registry_claims_decided_by_idx on horsegpt.registry_claims (decided_by);
create index registry_claims_status_idx on horsegpt.registry_claims (status, created_at) where status = 'pending';

create table horsegpt.registry_links (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('person', 'horse')),
  slug text not null check (slug ~ '^[a-f0-9]{12}$'),
  page_name text not null check (char_length(page_name) between 1 and 200),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('self', 'owner', 'breeder', 'trainer', 'rider')),
  claim_id uuid references horsegpt.registry_claims (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references auth.users (id) on delete set null
);
create unique index registry_links_one_active on horsegpt.registry_links (kind, slug, user_id, role) where status = 'active';
-- a person page belongs to one member
create unique index registry_links_one_self on horsegpt.registry_links (slug) where kind = 'person' and status = 'active';
create index registry_links_page_idx on horsegpt.registry_links (kind, slug) where status = 'active';
create index registry_links_user_idx on horsegpt.registry_links (user_id);
create index registry_links_claim_idx on horsegpt.registry_links (claim_id);
create index registry_links_removed_by_idx on horsegpt.registry_links (removed_by);

alter table horsegpt.registry_claims enable row level security;
alter table horsegpt.registry_claims force row level security;
alter table horsegpt.registry_links enable row level security;
alter table horsegpt.registry_links force row level security;
revoke all on horsegpt.registry_claims, horsegpt.registry_links from anon, authenticated;
grant select on horsegpt.registry_claims, horsegpt.registry_links to authenticated;
create policy registry_claims_select on horsegpt.registry_claims for select to authenticated
  using (claimant = (select auth.uid()) or horsegpt.is_admin());
create policy registry_links_select on horsegpt.registry_links for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

-- Is this member an active owner of this horse page?
create function horsegpt.registry_is_owner(p_user uuid, p_kind text, p_slug text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug and l.user_id = p_user
                   and l.status = 'active' and l.role in ('self', 'owner'));
$$;

-- Approve one claim: link the page to the member. Internal.
create function horsegpt.registry_link_internal(p_claim uuid, p_by uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.registry_claims%rowtype;
begin
  select * into c from horsegpt.registry_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023'; end if;
  if c.kind = 'person' and exists (select 1 from horsegpt.registry_links l where l.kind = 'person' and l.slug = c.slug
                                     and l.status = 'active' and l.user_id <> c.claimant) then
    raise exception 'HG_ALREADY_CLAIMED: another member holds this page; remove them first' using errcode = '22023';
  end if;
  update horsegpt.registry_claims set status = 'approved', decided_by = p_by, decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = p_claim;
  insert into horsegpt.registry_links (kind, slug, page_name, user_id, role, claim_id)
  values (c.kind, c.slug, c.page_name, c.claimant, c.role, c.id)
  on conflict do nothing;
  if c.kind = 'person' then
    update horsegpt.registry_claims set status = 'rejected', decided_by = p_by, decided_at = now(),
           decision_note = 'Another claim on this page was approved'
     where kind = 'person' and slug = c.slug and status = 'pending' and id <> c.id;
  end if;
  perform horsegpt.notify(c.claimant, 'account', 'claim_approved',
    case when c.kind = 'person' then 'Your page is yours: ' else 'You''re now linked to ' end || c.page_name, null,
    '/' || c.kind || '/' || c.slug, p_by, 'registry_claim', c.id);
end $$;

-- Server only: file a claim. The server has already asked the results database for the yes/no proof check with the
-- member's verified phone / confirmed email (never typed into the form). Returns 'approved' or 'pending'.
create function horsegpt.service_registry_claim(p_user uuid, p_kind text, p_slug text, p_name text, p_role text,
  p_phone_matched boolean, p_email_matched boolean, p_contacts_on_file integer, p_record_role text, p_member_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_proof text; v_note text; v_auto boolean := false; v_owners integer; o record;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null) then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if p_kind not in ('person', 'horse') or coalesce(p_slug, '') !~ '^[a-f0-9]{12}$' then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (p_kind = 'person') <> (p_role = 'self') or p_role not in ('self', 'owner', 'breeder', 'trainer', 'rider') then
    raise exception 'HG_BAD_ROLE' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 200 then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.registry_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= 5 then
    raise exception 'HG_CLAIM_LIMIT: 5 claims a day; try again tomorrow' using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug and l.user_id = p_user
               and l.status = 'active' and l.role = p_role) then
    raise exception 'HG_ALREADY_YOURS' using errcode = '22023';
  end if;
  if p_kind = 'person' and exists (select 1 from horsegpt.registry_links l where l.kind = 'person' and l.slug = p_slug
                                     and l.status = 'active' and l.role = 'self' and l.user_id <> p_user) then
    -- someone already holds it: the claim goes to an admin (it may be a mix-up of two people with one name)
    v_owners := 1;
  else
    select count(*) into v_owners from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug
      and l.status = 'active' and l.role in ('self', 'owner');
  end if;

  v_proof := case when coalesce(p_phone_matched, false) then 'phone_match'
                  when coalesce(p_email_matched, false) then 'email_match'
                  when p_kind = 'horse' and p_record_role in ('owner', 'breeder', 'stallion_owner') then 'record_match'
                  else 'review' end;
  v_note := case v_proof
      when 'phone_match' then 'Verified phone matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'email_match' then 'Confirmed email matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'record_match' then 'Member holds the person page the records list as this horse''s ' || replace(p_record_role, '_', ' ')
      else 'No contact on file matched (' || coalesce(p_contacts_on_file, 0) || ' on file); needs a review' end
    || case when v_owners > 0 then '; page already has ' || v_owners || ' member(s) linked' else '' end;
  v_auto := v_owners = 0 and (
              (v_proof in ('phone_match', 'email_match') and coalesce(p_contacts_on_file, 0) between 1 and 3)
           or (v_proof = 'record_match' and p_role in ('owner', 'breeder')));

  insert into horsegpt.registry_claims (kind, slug, page_name, claimant, role, proof_kind, proof_note, member_note)
  values (p_kind, p_slug, left(btrim(p_name), 200), p_user, p_role, v_proof, v_note,
          nullif(left(btrim(coalesce(p_member_note, '')), 500), ''))
  on conflict (kind, slug, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505'; end if;

  if v_auto then
    perform horsegpt.registry_link_internal(v_id, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  -- tell the members who already hold this horse page: they can say yes or no
  if p_kind = 'horse' then
    for o in select distinct l.user_id from horsegpt.registry_links l where l.kind = 'horse' and l.slug = p_slug
               and l.status = 'active' and l.role = 'owner' and l.user_id <> p_user loop
      perform horsegpt.notify(o.user_id, 'account', 'claim_request', 'A member asked to be added to ' || left(btrim(p_name), 120),
        'Say yes or no on the horse page.', '/horse/' || p_slug, p_user, 'registry_claim', v_id);
    end loop;
  end if;
  return 'pending';
end $$;

-- What a page shows about claims. Never shows contact details; owners show as first name + last initial.
create function horsegpt.registry_page_state(p_kind text, p_slug text)
returns table (members jsonb, my_claim_id uuid, my_claim_status text, my_role text, can_decide boolean, pending jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_can boolean;
begin
  v_can := v_me is not null and (horsegpt.is_admin() or (p_kind = 'horse' and horsegpt.registry_is_owner(v_me, p_kind, p_slug)));
  return query
  select
    coalesce((select jsonb_agg(jsonb_build_object('name', a.first_name || ' ' || left(a.last_name, 1) || '.', 'role', l.role,
                'is_me', l.user_id = v_me, 'link_id', case when l.user_id = v_me then l.id end) order by l.created_at)
              from horsegpt.registry_links l join horsegpt.accounts a on a.user_id = l.user_id
              where l.kind = p_kind and l.slug = p_slug and l.status = 'active'), '[]'::jsonb),
    (select c.id from horsegpt.registry_claims c where c.kind = p_kind and c.slug = p_slug and c.claimant = v_me order by c.created_at desc limit 1),
    (select c.status from horsegpt.registry_claims c where c.kind = p_kind and c.slug = p_slug and c.claimant = v_me order by c.created_at desc limit 1),
    (select c.role from horsegpt.registry_claims c where c.kind = p_kind and c.slug = p_slug and c.claimant = v_me order by c.created_at desc limit 1),
    v_can,
    case when v_can then coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', a.first_name || ' ' || a.last_name,
              'role', c.role, 'proof', c.proof_note, 'note', c.member_note, 'at', c.created_at) order by c.created_at)
              from horsegpt.registry_claims c join horsegpt.accounts a on a.user_id = c.claimant
              where c.kind = p_kind and c.slug = p_slug and c.status = 'pending' and c.claimant <> v_me), '[]'::jsonb)
         else '[]'::jsonb end;
end $$;

-- Admin, or (horse pages) a member who already owns the page: approve or reject a waiting claim.
create function horsegpt.registry_decide_claim(p_claim uuid, p_decision text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.registry_claims%rowtype; v_me uuid := (select auth.uid());
begin
  select * into c from horsegpt.registry_claims where id = p_claim;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023'; end if;
  if v_me is null or c.claimant = v_me
     or not (horsegpt.is_admin() or (c.kind = 'horse' and horsegpt.registry_is_owner(v_me, c.kind, c.slug))) then
    raise exception 'Only a HorseGPT admin or the horse''s owner can decide this' using errcode = '42501';
  end if;
  if p_decision = 'approve' then
    perform horsegpt.registry_link_internal(p_claim, v_me, p_note);
  elsif p_decision = 'reject' then
    update horsegpt.registry_claims set status = 'rejected', decided_by = v_me, decided_at = now(),
           decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = p_claim;
    perform horsegpt.notify(c.claimant, 'account', 'claim_rejected', 'Your claim on ' || c.page_name || ' was not approved',
      nullif(left(btrim(coalesce(p_note, '')), 500), ''), '/' || c.kind || '/' || c.slug, v_me, 'registry_claim', c.id);
  else
    raise exception 'HG_BAD_DECISION' using errcode = '22023';
  end if;
end $$;

create function horsegpt.registry_withdraw_claim(p_claim uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.registry_claims set status = 'withdrawn', decided_by = (select auth.uid()), decided_at = now()
   where id = p_claim and claimant = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
end $$;

-- A member takes themselves off a page (kept as removed, never deleted). Admins can remove anyone.
create function horsegpt.registry_leave(p_link uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.registry_links set status = 'removed', removed_at = now(), removed_by = (select auth.uid())
   where id = p_link and status = 'active' and (user_id = (select auth.uid()) or horsegpt.is_admin());
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
end $$;

create function horsegpt.registry_my_links()
returns table (id uuid, kind text, slug text, page_name text, role text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.kind, l.slug, l.page_name, l.role, l.created_at from horsegpt.registry_links l
   where l.user_id = (select auth.uid()) and l.status = 'active' order by l.created_at desc;
$$;

create function horsegpt.admin_registry_claims(p_status text default 'pending')
returns table (id uuid, kind text, slug text, page_name text, role text, claimant_name text, member_no bigint, proof_kind text,
  proof_note text, member_note text, status text, decision_note text, created_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select c.id, c.kind, c.slug, c.page_name, c.role, a.first_name || ' ' || a.last_name, a.member_no::bigint, c.proof_kind,
         c.proof_note, c.member_note, c.status, c.decision_note, c.created_at, c.decided_at
    from horsegpt.registry_claims c join horsegpt.accounts a on a.user_id = c.claimant
   where p_status = 'all' or c.status = p_status
   order by c.created_at desc limit 300;
end $$;

revoke all on function horsegpt.registry_is_owner(uuid, text, text) from public, anon, authenticated;
revoke all on function horsegpt.registry_link_internal(uuid, uuid, text) from public, anon, authenticated;
revoke all on function horsegpt.service_registry_claim(uuid, text, text, text, text, boolean, boolean, integer, text, text) from public, anon, authenticated;
grant execute on function horsegpt.service_registry_claim(uuid, text, text, text, text, boolean, boolean, integer, text, text) to service_role;
revoke all on function horsegpt.registry_page_state(text, text) from public, anon;
revoke all on function horsegpt.registry_decide_claim(uuid, text, text) from public, anon;
revoke all on function horsegpt.registry_withdraw_claim(uuid) from public, anon;
revoke all on function horsegpt.registry_leave(uuid) from public, anon;
revoke all on function horsegpt.registry_my_links() from public, anon;
revoke all on function horsegpt.admin_registry_claims(text) from public, anon;
grant execute on function horsegpt.registry_page_state(text, text), horsegpt.registry_decide_claim(uuid, text, text),
  horsegpt.registry_withdraw_claim(uuid), horsegpt.registry_leave(uuid), horsegpt.registry_my_links(),
  horsegpt.admin_registry_claims(text) to authenticated;
grant select on horsegpt.registry_claims, horsegpt.registry_links to service_role;
