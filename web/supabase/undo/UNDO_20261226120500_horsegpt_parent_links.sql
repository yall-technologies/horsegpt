-- Undo: nobody can ask or answer any more. Parents already connected stay connected; asks still waiting are kept but never count.
drop function if exists horsegpt.admin_parent_check(uuid, boolean, text);
drop function if exists horsegpt.admin_parent_checks();
drop function if exists horsegpt.parent_link_end(uuid);
drop function if exists horsegpt.parent_answer(uuid, boolean);
drop function if exists horsegpt._parent_link_done(uuid, uuid);
drop function if exists horsegpt.my_parent_links();
drop function if exists horsegpt._pair_blocked(uuid, uuid);
drop function if exists horsegpt.parent_ask(text, boolean);
drop function if exists horsegpt._parent_links_on();
drop index if exists horsegpt_lockbox.guardian_links_one_open;
drop index if exists horsegpt_lockbox.guardian_links_checked_by_idx;
alter table horsegpt_lockbox.guardian_links drop column if exists block_seen_at, drop column if exists checked_by, drop column if exists accepted_at;
delete from horsegpt.feature_flags where key = 'parent_links';
delete from horsegpt.setting_definitions where key in ('parent_asks_per_day', 'parent_links_max', 'parent_links_staff_check');
delete from horsegpt.system_settings where key in ('parent_asks_per_day', 'parent_links_max', 'parent_links_staff_check');
