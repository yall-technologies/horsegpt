-- Undo of 20261226010600_horsegpt_event_notices.sql. Put the older web version back first.
delete from core.node_sources where home_table in ('event_blasts');
drop table if exists horsegpt.event_blasts;
drop function if exists horsegpt.event_blast(uuid,uuid,text,text);
drop function if exists horsegpt.producer_today();
