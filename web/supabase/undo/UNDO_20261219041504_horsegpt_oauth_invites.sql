-- Undo for migrations/20261219041504_horsegpt_oauth_invites.sql.
drop trigger if exists horsegpt_a_oauth_invite on auth.users;
drop function if exists horsegpt.oauth_invite_fill();
drop function if exists horsegpt.oauth_invite_claim(text,text,text,text,text,text);
drop table if exists horsegpt_lockbox.oauth_invite_claims;
