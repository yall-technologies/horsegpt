-- Load test Dec 16: the side menu on EVERY signed-in page called social_notifications(60) only to count unread rows.
-- That runs member_card / blocked_either / display_name per row (~45 ms). This returns the same number
-- (unread rows among the newest 60 the Notifications page would show) with none of the per-row name lookups.
create or replace function horsegpt.social_unread_count()
returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from (
    select n.read_at
    from horsegpt.notifications n
    where n.user_id = (select auth.uid()) and n.show_in_app and (select horsegpt.is_member())
      and horsegpt.test_row_visible(n.actor)
    order by n.created_at desc
    limit 60
  ) x
  where x.read_at is null;
$$;
revoke all on function horsegpt.social_unread_count() from public, anon;
grant execute on function horsegpt.social_unread_count() to authenticated;
