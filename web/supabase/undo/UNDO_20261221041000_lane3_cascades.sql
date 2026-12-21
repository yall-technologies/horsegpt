drop function if exists horsegpt.lane3_emit_cascade(uuid, uuid, text, text[]);
drop table if exists horsegpt.lane3_cascade_events;
drop function if exists horsegpt.lane3_brand_cascade(uuid);
drop function if exists horsegpt.lane3_registration_cascade(uuid);
drop function if exists horsegpt.lane3_coggins_cascade(uuid);
drop function if exists horsegpt.lane3_close_temporal(uuid, text);
drop table if exists horsegpt.lane3_cascade_log;
