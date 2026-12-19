-- Force row security on horsegpt.inviter_rollups (checklist row 90 / Handoffs row 69a).
-- Owner postgres has BYPASSRLS, so SECURITY DEFINER keep_inviter_rollup + paying_upline keep working.
-- UNDO: alter table horsegpt.inviter_rollups no force row level security;
begin;
alter table horsegpt.inviter_rollups force row level security;
revoke all on horsegpt.inviter_rollups from public, anon, authenticated;
commit;
