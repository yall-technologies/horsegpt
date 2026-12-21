-- Undo Lane 2 graph RPCs.
drop function if exists horsegpt.lane2_equistat_cascade(uuid, uuid, text, text, date, integer, integer, text);
drop function if exists horsegpt.lane2_claim_invite(text, uuid);
drop table if exists horsegpt.lane2_claim_invites;
drop function if exists horsegpt.lane2_active_edge(uuid, text);
drop function if exists horsegpt.lane2_coggins_ready(uuid);
drop function if exists horsegpt.lane2_rule_int(text);
