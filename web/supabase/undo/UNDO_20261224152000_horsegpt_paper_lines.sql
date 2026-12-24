-- Undo of 20261224152000_horsegpt_paper_lines.sql. Put the code of this branch back first: the upload screen calls these functions.
-- Lines and facts members already saved stay.
drop function if exists horsegpt.upload_lines_save(uuid, uuid, jsonb);
drop function if exists horsegpt.paper_line_is_horse_fact(text, text);
