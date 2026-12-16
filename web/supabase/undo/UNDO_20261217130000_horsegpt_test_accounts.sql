-- Undo of 20261217130000_horsegpt_test_accounts.sql (run as the database owner).
drop policy if exists listings_hide_test on horsegpt.listings;
drop policy if exists auctions_hide_test on horsegpt.auctions;
drop policy if exists event_auction_lots_hide_test on horsegpt.event_auction_lots;
drop policy if exists learn_courses_hide_test on horsegpt.learn_courses;
drop policy if exists profiles_hide_test on horsegpt.profiles;
drop policy if exists notifications_hide_test on horsegpt.notifications;
-- member_card back to the version in 20261216140000_horsegpt_profiles_social.sql
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member();
$$;
-- can_view_listing, can_see_lot, learn_item_visible, social_notifications: re-run their definitions from
-- 20261217050000_horsegpt_wave4_market.sql, 20261216330000_horsegpt_events_extra.sql, 20261217030000_horsegpt_wave5_learn.sql
-- and 20261217010000_horsegpt_wave5_social.sql (the only change here is the added horsegpt.test_row_visible(...) condition).
drop trigger if exists accounts_flag_test on horsegpt.accounts;
drop function if exists horsegpt.admin_set_test_account(uuid, boolean), horsegpt.test_row_visible(uuid),
  horsegpt.is_test_account(uuid), horsegpt.flag_test_account();
alter table horsegpt.accounts drop column if exists is_test;
