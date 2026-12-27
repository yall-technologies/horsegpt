-- Undo of 20261226160100_horsegpt_health_tables.sql. Undo the later health files first and put the older web version back.
-- Horse records and medicine plans stay. What goes: older words of records, records taken off, links and who opened them, notes left on links, asks, watches and Admin's list changes.
-- What an owner kept to themselves since UNDO_20261226190000 ran is set aside too, while the record still says so.
select horsegpt_lockbox.health_set_aside();
delete from core.node_sources where home_table in ('health_lists', 'care_record_history', 'health_shares', 'health_share_views', 'health_share_notes', 'health_asks', 'health_watches');
drop table if exists horsegpt.health_watches, horsegpt.health_asks, horsegpt.health_share_notes, horsegpt.health_share_views, horsegpt.health_shares, horsegpt.care_record_history, horsegpt.health_lists;
drop function if exists horsegpt.health_link_mine(uuid, uuid);
alter table horsegpt.outbreak_alerts drop column if exists lat, drop column if exists lng;
drop index if exists horsegpt.medication_plans_course_idx;
alter table horsegpt.medication_plans drop column if exists course_id, drop column if exists stage, drop column if exists supply_doses;
alter table horsegpt.horse_shares drop column if exists health_until;
alter table horsegpt.care_records drop column if exists only_me;
