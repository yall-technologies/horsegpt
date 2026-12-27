-- Undo: money requests and splits go away, with the ones members made. No money was ever moved by them.
drop function if exists horsegpt.cash_request_answer(uuid, text);
drop function if exists horsegpt.cash_ask(jsonb, integer, text, text);
drop function if exists horsegpt.cash_note(text);
drop function if exists horsegpt.cash_caller();
drop function if exists horsegpt.cash_dollars(bigint);
delete from horsegpt.setting_definitions where key in ('cash_request_max_cents', 'cash_requests_a_day', 'cash_split_people', 'cash_request_days', 'cash_remind_hours', 'cash_note_letters');
delete from horsegpt.system_settings where key in ('cash_request_max_cents', 'cash_requests_a_day', 'cash_split_people', 'cash_request_days', 'cash_remind_hours', 'cash_note_letters');
delete from core.graph_edges e using ident.things t
 where t.home_table in ('horsegpt.cash_splits', 'horsegpt.cash_requests') and t.thing_uuid in (e.from_uuid, e.to_uuid);
delete from ident.things where home_table in ('horsegpt.cash_splits', 'horsegpt.cash_requests');
delete from core.node_sources where home_table in ('cash_splits', 'cash_requests');
drop table if exists horsegpt.cash_requests;
drop table if exists horsegpt.cash_splits;
