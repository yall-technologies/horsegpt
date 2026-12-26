-- Undo of 20261225180700_horsegpt_events_finds.sql. Put the older web version back first. Events staff already added stay, without their source.
delete from core.node_sources where home_table in ('event_finds', 'event_find_turns');
delete from horsegpt.prompts where key = 'events.extract_finds';
drop function if exists horsegpt.admin_event_find_decide(uuid, boolean, text, date);
drop function if exists horsegpt.event_finds_save(jsonb, text);
drop function if exists horsegpt.event_find_searched(text, integer);
drop function if exists horsegpt.event_find_searches_next();
drop table if exists horsegpt.event_find_turns;
drop table if exists horsegpt.event_finds;
delete from horsegpt.event_sources where key = 'web_finds';
