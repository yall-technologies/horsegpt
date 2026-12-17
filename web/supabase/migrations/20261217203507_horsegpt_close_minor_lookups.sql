-- Child safety + Security seats (Seat walk Dec 17): any signed-in member could ask whether ANY other
-- account is a minor or under 13. These lookups are only used inside other database functions that run
-- with the owner's rights, so members and the public don't need to call them directly.
-- Also tidies two trigger functions the Security Advisor lists as callable by the public (they can't
-- really be called that way, but the grant shouldn't be there).
-- Undo: web/supabase/undo/UNDO_20261217203507_horsegpt_close_minor_lookups.sql
revoke execute on function horsegpt.is_minor_account(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.is_under_13_account(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.learn_age_group(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.member_age_group(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.answer_cache_scrub() from public, anon, authenticated;
revoke execute on function horsegpt.keep_inviter_rollup() from public, anon, authenticated;
grant execute on function horsegpt.is_minor_account(uuid) to service_role;
grant execute on function horsegpt.is_under_13_account(uuid) to service_role;
grant execute on function horsegpt.learn_age_group(uuid) to service_role;
grant execute on function horsegpt.member_age_group(uuid) to service_role;
