-- Undo of 20261224221000_horsegpt_payout_once.sql. The list of released payouts goes too; released money stays released.
drop function if exists horsegpt.lane4_release_payout(uuid, uuid);
drop function if exists horsegpt.payout_ready_cents(uuid);
alter function horsegpt.payout_release_checks(uuid, uuid) rename to lane4_release_payout;
grant execute on function horsegpt.lane4_release_payout(uuid, uuid) to authenticated;
drop table if exists horsegpt.payout_releases;
delete from core.node_sources where home_table = 'payout_releases';
delete from horsegpt.setting_definitions where key in ('payout_day_cents', 'payout_day_count');
delete from horsegpt.system_settings where key in ('payout_day_cents', 'payout_day_count');
