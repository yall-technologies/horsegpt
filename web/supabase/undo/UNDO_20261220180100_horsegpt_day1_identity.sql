-- Undo Day-1 identity spine.
drop trigger if exists accounts_username_immutable on horsegpt.accounts;
drop function if exists horsegpt.accounts_username_immutable();
drop table if exists horsegpt.country_allowlist;
drop table if exists horsegpt.rate_limit_rules;
drop table if exists horsegpt_lockbox.parent_handoff_tokens;
drop table if exists horsegpt.invite_waitlist;
