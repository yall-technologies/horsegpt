-- Undo for change file M4 (20261219113000_horsegpt_messages_group_copy.sql).
-- Stops the two places keeping in step, then removes from the new store only the rows this file copied from the group
-- chat and barn notes (by the recorded ids). Messages written in Messages' group chats stay in both places, because
-- people wrote them. The copy record table stays (dropping a table needs Kinnon's go).
drop trigger if exists dm_sync_from_barn on horsegpt.barn_messages;
drop trigger if exists dm_sync_to_group on horsegpt_lockbox.dm_messages;
drop trigger if exists dm_sync_from_group on horsegpt_lockbox.group_messages;
drop function if exists horsegpt.dm_sync_from_barn();
drop function if exists horsegpt.dm_sync_to_group();
drop function if exists horsegpt.dm_sync_from_group();

delete from horsegpt_lockbox.dm_messages d
 using horsegpt_lockbox.dm_copy_log c
 where c.source in ('group_messages', 'barn_messages') and d.id = c.source_id;
delete from horsegpt_lockbox.dm_copy_log where source in ('group_messages', 'barn_messages');

drop function if exists horsegpt.dm_mirror_barn_row(uuid);
drop function if exists horsegpt.dm_mirror_group_row(uuid);
drop function if exists horsegpt.dm_chat_thread(text, uuid);
