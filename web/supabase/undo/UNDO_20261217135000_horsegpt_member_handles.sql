-- Undo of 20261217131000_horsegpt_member_handles.sql (run as the database owner, after the test_accounts undo or before it).
-- social_notifications: re-run the version in 20261217130000_horsegpt_test_accounts.sql
drop function if exists horsegpt.member_by_handle(text), horsegpt.member_handles(uuid[]), horsegpt.member_handle_of(uuid);
drop function if exists horsegpt.auction_contact(uuid);
create function horsegpt.auction_contact(p_lot uuid)
returns table (role text, member_no bigint, name text)
language sql stable security definer set search_path = '' as $$
  select case when l.seller_id = (select auth.uid()) then 'winner' else 'seller' end,
         a.member_no::bigint, a.first_name || ' ' || left(a.last_name, 1) || '.'
  from horsegpt.event_auction_lots l
  join horsegpt.accounts a on a.user_id = case when l.seller_id = (select auth.uid()) then l.winner_id else l.seller_id end
  where l.id = p_lot and l.result = 'sold' and horsegpt.is_member()
    and (select auth.uid()) in (l.seller_id, l.winner_id);
$$;
revoke all on function horsegpt.auction_contact(uuid) from public, anon;
grant execute on function horsegpt.auction_contact(uuid) to authenticated;
-- member_label as in 20261217050000_horsegpt_wave4_market.sql
create or replace function horsegpt.member_label(p_user uuid, p_profile uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null else coalesce(
    (select p.name from horsegpt.profiles p
      where p_profile is not null and p.id = p_profile and p.visibility = 'members' and p.hidden_at is null
        and p.kind in ('farm', 'business', 'trainer', 'producer')
        and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
             and m.user_id = p_user and m.status = 'active' and m.role = 'admin'))),
    (select 'Member ' || a.member_no from horsegpt.accounts a where a.user_id = p_user),
    'Member') end;
$$;
-- member_card as in 20261217130000_horsegpt_test_accounts.sql (test filter kept; under-18 rule dropped)
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member() and horsegpt.test_row_visible(a.user_id);
$$;
alter table horsegpt.accounts drop constraint if exists accounts_public_handle_shape, drop constraint if exists accounts_public_handle_key;
alter table horsegpt.accounts drop column if exists public_handle;
drop function if exists horsegpt.new_public_handle();
