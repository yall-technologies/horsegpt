-- Three indexes, so Admin can show the newest facts found on the web and when each kind of notice last went out
-- without reading whole tables. Adds nothing else and changes no saved row.
-- Undo: supabase/undo/UNDO_20261224224000_horsegpt_admin_box_indexes.sql
create index if not exists known_facts_newest_found_idx on horsegpt.known_facts (created_at desc) where created_via = 'research';
create index if not exists notifications_kind_newest_idx on horsegpt.notifications (kind, created_at desc);
create index if not exists care_notifications_kind_newest_idx on horsegpt.care_notifications (kind, due_at desc);
