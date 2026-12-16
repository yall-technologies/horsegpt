-- HorseGPT: non-guessable public member handles + under-18 card rule (2026-12-16). Target: Supabase project "HorseGPT APP".
--
-- WHY: member pages were /members/<member_no> (1, 2, 3 ...), so anyone signed in could walk every profile, and the
-- number was printed in the UI ("#1"). The member NUMBER stays (coach member-number lookups, yalls_id window, support);
-- it just stops being the public address.
--
-- WHAT IT DOES
--   * accounts.public_handle: unique random 12-character code, made for every existing member now and every new one
--     by default. Members cannot change it (accounts update grants are per column; this column is not granted).
--   * member_handle_of(user) / member_handles(users[]) give the handle ONLY for members the caller may already see a
--     card for. member_by_handle(handle) resolves a handle to the user id under the same rule. There is deliberately
--     NO number -> handle function.
--   * member_card (and so member_profile, member pages, group lists, ...) now returns nothing for a member under 18
--     unless the caller is that member, an admin, or connected to them (follow both ways, shared team, inviter).
--     Before, a direct page open showed a minor's name, city and photo to any adult member. member_search already
--     hid minors from adults; this makes the card agree. Nothing was loosened.
--   * member_label (market seller labels) shows "Member AB12CD" (part of the handle), not "Member 1024"; test
--     accounts' labels start with "Test · " (only admins and test accounts can see their rows).
--   member_lookup(member_no) is kept as is: coaching voice notes and producer staff still resolve a typed member number.
--
-- UNDO: supabase/undo/UNDO_20261217131000_horsegpt_member_handles.sql

create or replace function horsegpt.new_public_handle()
returns text language sql volatile set search_path = '' as $$
  select substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
$$;

alter table horsegpt.accounts add column if not exists public_handle text;
update horsegpt.accounts set public_handle = horsegpt.new_public_handle() where public_handle is null;
alter table horsegpt.accounts alter column public_handle set default horsegpt.new_public_handle();
alter table horsegpt.accounts alter column public_handle set not null;
alter table horsegpt.accounts drop constraint if exists accounts_public_handle_key;
alter table horsegpt.accounts add constraint accounts_public_handle_key unique (public_handle);
alter table horsegpt.accounts drop constraint if exists accounts_public_handle_shape;
alter table horsegpt.accounts add constraint accounts_public_handle_shape check (public_handle ~ '^[a-z0-9]{12}$') not valid;
alter table horsegpt.accounts validate constraint accounts_public_handle_shape;

-- Card: under-18 members only for themselves, admins and connections. Test accounts stay hidden (see test_accounts).
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member()
    and horsegpt.test_row_visible(a.user_id)
    and (a.adult_on is null or a.adult_on <= current_date
         or a.user_id = (select auth.uid()) or horsegpt.is_admin()
         or horsegpt.is_connected((select auth.uid()), a.user_id));
$$;

create or replace function horsegpt.member_handle_of(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select a.public_handle from horsegpt.accounts a
   where a.user_id = p_user and exists (select 1 from horsegpt.member_card(p_user));
$$;

create or replace function horsegpt.member_handles(p_users uuid[])
returns table (user_id uuid, handle text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.public_handle
    from horsegpt.accounts a
   where a.user_id = any (coalesce(p_users[1:300], '{}'::uuid[]))
     and horsegpt.is_member()
     and exists (select 1 from horsegpt.member_card(a.user_id));
$$;

create or replace function horsegpt.member_by_handle(p_handle text)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.user_id from horsegpt.accounts a
   where a.public_handle = lower(btrim(coalesce(p_handle, ''))) and horsegpt.is_member()
     and exists (select 1 from horsegpt.member_card(a.user_id));
$$;

-- Seller label without the member number; test accounts marked.
create or replace function horsegpt.member_label(p_user uuid, p_profile uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null else
    case when horsegpt.is_test_account(p_user) then 'Test · ' else '' end || coalesce(
    (select p.name from horsegpt.profiles p
      where p_profile is not null and p.id = p_profile and p.visibility = 'members' and p.hidden_at is null
        and p.kind in ('farm', 'business', 'trainer', 'producer')
        and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
             and m.user_id = p_user and m.status = 'active' and m.role = 'admin'))),
    (select 'Member ' || upper(left(a.public_handle, 6)) from horsegpt.accounts a where a.user_id = p_user),
    'Member') end;
$$;

revoke all on function horsegpt.new_public_handle(), horsegpt.member_handle_of(uuid), horsegpt.member_handles(uuid[]),
  horsegpt.member_by_handle(text) from public, anon;
grant execute on function horsegpt.member_handle_of(uuid), horsegpt.member_handles(uuid[]),
  horsegpt.member_by_handle(text) to authenticated;
-- accounts is read by members only through its own-row policy; the handle column rides on the existing select grant.

-- Sold-lot contact (winner <-> seller): also hands back the other side's handle so the page link is not a member number.
-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$drop function if exists horsegpt.auction_contact(uuid)$g$;
    execute $g$create function horsegpt.auction_contact(p_lot uuid)
returns table (role text, member_no bigint, name text, handle text)
language sql stable security definer set search_path = '' as $$
  select case when l.seller_id = (select auth.uid()) then 'winner' else 'seller' end,
         a.member_no::bigint, a.first_name || ' ' || left(a.last_name, 1) || '.', a.public_handle
  from horsegpt.event_auction_lots l
  join horsegpt.accounts a on a.user_id = case when l.seller_id = (select auth.uid()) then l.winner_id else l.seller_id end
  where l.id = p_lot and l.result = 'sold' and horsegpt.is_member()
    and (select auth.uid()) in (l.seller_id, l.winner_id);
$$$g$;
    execute $g$revoke all on function horsegpt.auction_contact(uuid) from public, anon$g$;
    execute $g$grant execute on function horsegpt.auction_contact(uuid) to authenticated$g$;
  end if;
end $guard$;

-- Notifications written before this change (and by the triggers that still write "/members/<number>") are shown with the
-- handle address: the link is rewritten when read; no link is given when the member may not be seen.
create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body,
         case when n.link ~ '^/members/[0-9]+$' then
                (select '/members/' || a.public_handle from horsegpt.accounts a
                  where a.member_no = substring(n.link from '^/members/([0-9]+)$')::bigint
                    and exists (select 1 from horsegpt.member_card(a.user_id)))
              else n.link end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         null::bigint,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
    and horsegpt.test_row_visible(n.actor)
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- PREVIEW (read-only): every member gets a handle; nothing else changes for existing rows.
--   select count(*) total, count(public_handle) with_handle, count(distinct public_handle) distinct_handles from horsegpt.accounts;
-- Under-18 members whose card will now be hidden from non-connected adults:
--   select user_id, member_no, adult_on from horsegpt.accounts where adult_on > current_date order by member_no;
