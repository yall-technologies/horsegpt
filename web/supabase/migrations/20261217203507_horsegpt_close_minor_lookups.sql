-- Child safety + Security seats (Seat walk Dec 17), reworked after CI.
-- First try revoked all 4 age lookups from signed-in members; the row-security test showed
-- is_minor_account() and is_under_13_account() are called inside access rules and screens that run
-- as the signed-in member, so revoking them broke the app ("permission denied for function
-- is_minor_account").
-- Those two only answer yes/no, and minors are not hidden (MINORS-1), so they stay callable.
-- This file closes what members never need to call:
--   * learn_age_group() and member_age_group(): return the exact age band; used only inside
--     owner-rights functions.
--   * answer_cache_scrub() and keep_inviter_rollup(): trigger functions (triggers still fire;
--     EXECUTE is only checked when the trigger is created).
-- Undo: web/supabase/undo/UNDO_20261217203507_horsegpt_close_minor_lookups.sql
revoke execute on function horsegpt.learn_age_group(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.member_age_group(uuid) from public, anon, authenticated;
revoke execute on function horsegpt.answer_cache_scrub() from public, anon, authenticated;
revoke execute on function horsegpt.keep_inviter_rollup() from public, anon, authenticated;
grant execute on function horsegpt.learn_age_group(uuid) to service_role;
grant execute on function horsegpt.member_age_group(uuid) to service_role;
