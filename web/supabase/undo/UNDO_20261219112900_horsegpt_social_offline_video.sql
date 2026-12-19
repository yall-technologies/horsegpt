-- Undo 20261219112900 (Corral offline video). Removes the Admin switch.
begin;
delete from horsegpt.feature_flags where key = 'social_offline_videos';
commit;
