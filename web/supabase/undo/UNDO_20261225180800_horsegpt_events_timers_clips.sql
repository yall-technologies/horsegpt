-- Undo of 20261225180800_horsegpt_events_timers_clips.sql. Put the older web version back first. Runs a timer saved stay in the results.
delete from core.node_sources where home_table in ('event_timers', 'timer_reads', 'video_partners', 'video_partner_sales', 'run_clips');
drop function if exists horsegpt.admin_video_sales_save(uuid, date, bigint);
drop function if exists horsegpt.admin_video_partner_save(uuid, text, text, numeric, boolean);
drop function if exists horsegpt.video_partners_on();
drop function if exists horsegpt.run_clip_opened(uuid);
drop function if exists horsegpt.run_clips_list(uuid);
drop function if exists horsegpt.run_clip_drop(uuid);
drop function if exists horsegpt.run_clips_add(uuid, uuid, jsonb);
drop function if exists horsegpt.class_splits(uuid);
drop function if exists horsegpt.timer_take(text, jsonb);
drop function if exists horsegpt.class_up_now(uuid);
drop function if exists horsegpt.timer_set(uuid, uuid, boolean);
drop function if exists horsegpt.timer_pair(uuid, text, text, uuid);
drop table if exists horsegpt.run_clips;
drop table if exists horsegpt.video_partner_sales;
drop table if exists horsegpt.video_partners;
drop table if exists horsegpt.timer_reads;
drop table if exists horsegpt.event_timers;
