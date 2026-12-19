-- Kinnon rule MINORS-1 (Dec 16): minors' profiles, handles and follows are visible and followable like everyone else's;
-- a linked parent sees their activity. Takes back the under-18 card hiding added in 20261217135000. Meet 18+ and the
-- block on adults messaging minors are unchanged. Undo: re-run the member_card block of 20261217135000.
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
