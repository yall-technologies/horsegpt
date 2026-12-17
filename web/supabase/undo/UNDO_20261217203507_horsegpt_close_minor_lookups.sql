-- Undo for 20261217203507_horsegpt_close_minor_lookups.sql: put the grants back as they were.
grant execute on function horsegpt.is_minor_account(uuid) to public, anon, authenticated;
grant execute on function horsegpt.is_under_13_account(uuid) to public, anon, authenticated;
grant execute on function horsegpt.learn_age_group(uuid) to public, anon, authenticated;
grant execute on function horsegpt.member_age_group(uuid) to public, anon, authenticated;
grant execute on function horsegpt.answer_cache_scrub() to public, anon, authenticated;
grant execute on function horsegpt.keep_inviter_rollup() to public, anon, authenticated;
