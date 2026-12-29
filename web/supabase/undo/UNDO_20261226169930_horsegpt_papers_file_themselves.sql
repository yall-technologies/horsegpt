-- Undo of 20261226169930_horsegpt_papers_file_themselves.sql. Put the older code back FIRST: the new code reads these columns and calls these functions.
-- Records and draft events already made stay. A paper still waiting stays in line and is then read into lines to check, as before.
drop function if exists horsegpt.papers_untold();
drop function if exists horsegpt.paper_other_kind(uuid, text, text);
drop function if exists horsegpt.paper_send_back(uuid, text, jsonb, text);
drop function if exists horsegpt.paper_file_event(uuid, jsonb, jsonb, jsonb, jsonb, text, text);
drop function if exists horsegpt.paper_file_coggins(uuid, date, date, jsonb, jsonb, text, text);
drop function if exists horsegpt.paper_to_file(uuid, uuid, text, text);
alter table horsegpt.uploads drop column if exists file_tz;
alter table horsegpt.uploads drop column if exists file_as;
