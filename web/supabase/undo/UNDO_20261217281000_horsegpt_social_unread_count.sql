-- Undo: the app falls back to counting social_notifications rows if this function is missing.
drop function if exists horsegpt.social_unread_count();
