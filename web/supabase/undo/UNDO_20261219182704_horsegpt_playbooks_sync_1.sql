-- Undo playbooks sync 1: forget this sync's versions (the earlier sync's rows stay).
select horsegpt.playbook_unload(1);
