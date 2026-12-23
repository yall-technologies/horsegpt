-- Undo 20261223084000. Removes the three settings. The check fails while they are missing, so undo the code with it.
delete from horsegpt.setting_definitions where key in ('stale_guard_days', 'stale_guard_min_lines', 'stale_guard_share_percent');
delete from horsegpt.system_settings where key in ('stale_guard_days', 'stale_guard_min_lines', 'stale_guard_share_percent');
