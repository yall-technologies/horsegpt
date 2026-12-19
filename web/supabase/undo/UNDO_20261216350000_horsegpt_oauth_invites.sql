-- Undo for held/20261216350000_horsegpt_oauth_invites.sql (from the undo line in that file).
drop trigger if exists horsegpt_a_oauth_invite on auth.users;
drop function if exists horsegpt.oauth_invite_fill();
drop function if exists horsegpt.oauth_invite_claim(text,text,text,text,text,text);
drop table if exists horsegpt_lockbox.oauth_invite_claims;
