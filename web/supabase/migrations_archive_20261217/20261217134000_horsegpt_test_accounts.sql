-- HorseGPT: hide test accounts' rows from real members (2026-12-16). Target: Supabase project "HorseGPT APP". horsegpt schema only.
--
-- WHY: the owner's click-through found "TEST Proof Heel Horse" ($12,000) in Market, a live "TEST Proof online sale" in
-- Auctions, "TEST paid course" in Learn and "Test P. joined" notifications. They belong to the test accounts
-- (admin+hgtest-<type>@yallsai.com, the e2e/seed members and the "Test ..." proof members) and must never reach members.
--
-- WHAT IT DOES
--   * accounts.is_test (default false). Set once, below, for the accounts the preview SELECTs list; new sign-ups with
--     "hgtest-" in the email are flagged automatically; admins flag or unflag one with admin_set_test_account().
--   * test_row_visible(owner): true for ordinary owners; for a test owner true only for that owner, an admin, or another
--     test account. Signed-out / system callers (no auth.uid()) are not filtered.
--   * RESTRICTIVE select policies (they AND with every existing policy, so no page or function can forget them) on
--     listings, auctions, event_auction_lots, learn_courses, profiles (pages) and notifications (by actor).
--     listings, learn_courses, profiles and notifications force row security, so the definer functions that read them
--     (market_listing, learn_*, ...) are filtered too.
--   * member_card / member_search hide test accounts from the member directory and member pages (same rules as before
--     otherwise; this file does not touch the minor rules, see the handles migration).
--   Nothing is deleted. Admins and test accounts still see test rows (apps label them "Test").
--
-- PREVIEW: run the SELECTs in the "PREVIEW" block at the bottom (a comment) BEFORE applying; they list what is flagged
-- and what will be hidden.
--
-- UNDO: supabase/undo/UNDO_20261217130000_horsegpt_test_accounts.sql

alter table horsegpt.accounts add column if not exists is_test boolean not null default false;
comment on column horsegpt.accounts.is_test is 'Test account: its listings, auctions, courses, pages and notifications are hidden from real members.';

-- One-shot flag of the existing test accounts (see PREVIEW 1). Not a trigger on names: real tests use "Test" names too.
update horsegpt.accounts a set is_test = true
  from auth.users u
 where u.id = a.user_id and not a.is_test
   and (u.email ilike '%hgtest-%' or u.email ilike '%@example.test' or u.email ilike 'e2e.%'
        or lower(btrim(a.first_name)) = 'test');

-- New sign-ups from the hgtest- family are flagged on the way in.
create or replace function horsegpt.flag_test_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_test and exists (select 1 from auth.users u where u.id = new.user_id and u.email ilike '%hgtest-%') then
    new.is_test := true;
  end if;
  return new;
end $$;
drop trigger if exists accounts_flag_test on horsegpt.accounts;
create trigger accounts_flag_test before insert on horsegpt.accounts for each row execute function horsegpt.flag_test_account();

create or replace function horsegpt.is_test_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select a.is_test from horsegpt.accounts a where a.user_id = p_user), false);
$$;

create or replace function horsegpt.test_row_visible(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is null
      or (select auth.uid()) is null
      or not horsegpt.is_test_account(p_owner)
      or p_owner = (select auth.uid())
      or horsegpt.is_admin()
      or horsegpt.is_test_account((select auth.uid()));
$$;

-- Admin switch.
create or replace function horsegpt.admin_set_test_account(p_user uuid, p_test boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update horsegpt.accounts set is_test = coalesce(p_test, false) where user_id = p_user;
end $$;

revoke all on function horsegpt.flag_test_account(), horsegpt.is_test_account(uuid), horsegpt.test_row_visible(uuid),
  horsegpt.admin_set_test_account(uuid, boolean) from public, anon;
grant execute on function horsegpt.is_test_account(uuid), horsegpt.test_row_visible(uuid),
  horsegpt.admin_set_test_account(uuid, boolean) to authenticated;

-- Restrictive policies.
drop policy if exists listings_hide_test on horsegpt.listings;
create policy listings_hide_test on horsegpt.listings as restrictive for select to authenticated
  using (horsegpt.test_row_visible(seller_id));
drop policy if exists auctions_hide_test on horsegpt.auctions;
create policy auctions_hide_test on horsegpt.auctions as restrictive for select to authenticated
  using (horsegpt.test_row_visible(host_id));
-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$drop policy if exists event_auction_lots_hide_test on horsegpt.event_auction_lots$g$;
    execute $g$create policy event_auction_lots_hide_test on horsegpt.event_auction_lots as restrictive for select to authenticated
  using (horsegpt.test_row_visible(seller_id))$g$;
  end if;
end $guard$;
drop policy if exists learn_courses_hide_test on horsegpt.learn_courses;
create policy learn_courses_hide_test on horsegpt.learn_courses as restrictive for select to authenticated
  using (horsegpt.test_row_visible(author_id));
drop policy if exists profiles_hide_test on horsegpt.profiles;
create policy profiles_hide_test on horsegpt.profiles as restrictive for select to authenticated
  using (horsegpt.test_row_visible(owner_id));
drop policy if exists notifications_hide_test on horsegpt.notifications;
create policy notifications_hide_test on horsegpt.notifications as restrictive for select to authenticated
  using (horsegpt.test_row_visible(actor));

-- Member directory and member pages: the card (used by member_profile, groups, messages, ...) and search skip test accounts.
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
    and horsegpt.test_row_visible(a.user_id);
$$;

-- Definer helpers and functions that read these tables run with the owner's rights, which skip row security on the live
-- database, so they carry the same rule themselves (bodies are the current ones plus the test filter).
create or replace function horsegpt.can_view_listing(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and horsegpt.test_row_visible(l.seller_id) and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or (l.status = 'active' and l.expires_at > now() and horsegpt.account_active(l.seller_id)
          and not horsegpt.blocked_either(l.seller_id))));
$$;

-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$create or replace function horsegpt.can_see_lot(p_lot uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_auction_lots l where l.id = p_lot
    and horsegpt.test_row_visible(l.seller_id)
    and (l.seller_id = (select auth.uid()) or (horsegpt.is_member() and not horsegpt.blocked_by_me(l.seller_id))));
$$$g$;
  end if;
end $guard$;

create or replace function horsegpt.learn_item_visible(p_author uuid, p_barn uuid, p_status text, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or (p_author is not null and p_author = (select auth.uid()))
    or (p_hidden is null
        and horsegpt.test_row_visible(p_author)
        and (p_author is null or (horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)))
        and (p_status = 'published'
             or (p_barn is not null and (horsegpt.barn_can(p_barn, 'any') or horsegpt.is_team_member(p_barn))))));
$$;

create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body, n.link,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.member_no_of(n.actor) end,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
    and horsegpt.test_row_visible(n.actor)
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- PREVIEW (read-only; run on the live database BEFORE applying): supabase/preview/20261217130000_test_accounts_preview.sql
-- It lists every account that will be flagged and every listing, auction, event auction, course, page and notification
-- of theirs that members stop seeing.
