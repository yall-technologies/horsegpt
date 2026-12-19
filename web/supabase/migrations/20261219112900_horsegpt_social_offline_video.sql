-- Corral offline video (Phase 3 Track A, stress case SO-ST-117): members save a video to their phone and play it
-- with no signal. The file and the play count queue live on the phone (browser storage); nothing new is stored
-- here except the Admin switch. Watch time played offline is sent through the same watch_events rules when the
-- signal comes back, so a video that was hidden or deleted in the meantime is dropped from the phone and its
-- queued plays are refused by row security as before.
-- Additive only. Undo: supabase/undo/UNDO_20261219112900_horsegpt_social_offline_video.sql.

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_offline_videos', true, false, 'Save videos to the phone and play them with no signal. Off: the save button is hidden; saved copies still play until removed.')
on conflict (key) do nothing;
