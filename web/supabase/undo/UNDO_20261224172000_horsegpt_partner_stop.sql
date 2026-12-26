-- Undo: take the partner switch and the per-key stop away. Put the older code back first: the new code answers "off" with no switch row.
drop function if exists horsegpt.admin_set_partner_key(uuid, boolean, text);
delete from horsegpt.ai_runtime_settings where key = 'public_api_stop_check_seconds';
delete from horsegpt.feature_flags where key = 'partner_api_on';
