-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- Functions
drop function if exists horsegpt.msg_my_prefs();
drop function if exists horsegpt.msg_history(uuid);
drop function if exists horsegpt.msg_saved_list();
drop function if exists horsegpt.msg_people(uuid);
drop function if exists horsegpt.msg_search(text, uuid);
drop function if exists horsegpt.msg_read(uuid);
drop function if exists horsegpt.msg_typing(uuid);
drop function if exists horsegpt.msg_pulse(uuid);
drop function if exists horsegpt.msg_list(uuid, timestamptz, timestamptz, int, text);
drop function if exists horsegpt.msg_head(uuid);
drop function if exists horsegpt.msg_unread();
drop function if exists horsegpt.msg_inbox(text, text, text, boolean, int);
drop function if exists horsegpt._msg_mine();
drop function if exists horsegpt._msg_last_read(uuid, text);
drop function if exists horsegpt._msg_alerts(uuid, uuid);
drop function if exists horsegpt._msg_shows(text, uuid, uuid);
