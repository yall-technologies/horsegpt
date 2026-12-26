-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- Functions
drop function if exists horsegpt.guardian_msg_rules_set(uuid, boolean, boolean);
drop function if exists horsegpt.guardian_msg_rules(uuid);
drop function if exists horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int);
drop function if exists horsegpt.guardian_msg_chats(uuid);
