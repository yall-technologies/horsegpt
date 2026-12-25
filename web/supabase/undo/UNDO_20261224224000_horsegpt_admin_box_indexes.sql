-- Undo of 20261224224000_horsegpt_admin_box_indexes.sql. The screens still work, only slower.
drop index if exists horsegpt.known_facts_newest_found_idx;
drop index if exists horsegpt.notifications_kind_newest_idx;
drop index if exists horsegpt.care_notifications_kind_newest_idx;
