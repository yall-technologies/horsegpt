-- Undo for migrations/20261220170000_horsegpt_roadmap_change_requests.sql
drop function if exists horsegpt.studio_decide_roadmap_change_request(uuid, text, text);
drop function if exists horsegpt.studio_list_roadmap_change_requests();
drop function if exists horsegpt.studio_create_roadmap_change_request(text, text, text, text, text);
drop table if exists horsegpt.roadmap_change_requests;
