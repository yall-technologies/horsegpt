-- Undo playbooks sync 1: forget this sync's versions (no begin/commit: the pipeline runs one).
select horsegpt.playbook_unload(1);
