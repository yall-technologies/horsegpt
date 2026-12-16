-- Undo 20261217320000_horsegpt_team_join_requests (team members already added by an accepted request stay on the team).
drop function if exists horsegpt.team_my_request(uuid);
drop function if exists horsegpt.team_requests_to_answer();
drop function if exists horsegpt.team_cancel_request(uuid);
drop function if exists horsegpt.team_answer_request(uuid, boolean);
drop function if exists horsegpt.team_request_join(uuid, text, text, text);
drop table if exists horsegpt.team_join_requests;
