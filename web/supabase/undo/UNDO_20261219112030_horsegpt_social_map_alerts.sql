-- Undo 20261219112030 (Corral W36). Removes check-ins, Footsteps, Local spot and area alerts.
begin;
drop function if exists horsegpt.local_checkins(integer);
drop function if exists horsegpt.my_area_alerts();
drop function if exists horsegpt.my_local_spot();
drop function if exists horsegpt.miles_between(double precision, double precision, double precision, double precision);
drop view if exists horsegpt.footsteps;
drop table if exists horsegpt.alert_reads;
drop table if exists horsegpt.area_alerts;
drop table if exists horsegpt.checkins;
drop function if exists horsegpt.checkin_visible(uuid, text);
drop function if exists horsegpt.social_flag(text);
revoke insert (local_lat, local_lng), update (local_lat, local_lng) on horsegpt.social_member_prefs from authenticated;
alter table horsegpt.social_member_prefs drop column if exists local_lng, drop column if exists local_lat;
delete from horsegpt.feature_flags where key in ('social_map', 'social_local', 'social_checkins', 'social_alerts', 'social_alerts_red_takeover');
delete from horsegpt.system_settings where key = 'social_local_radius_miles';
commit;
