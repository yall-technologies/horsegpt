-- Undo playbooks sync 1: forget this sync's versions (the earlier sync's rows stay).
begin;
select horsegpt.playbook_unload(1);
commit;
