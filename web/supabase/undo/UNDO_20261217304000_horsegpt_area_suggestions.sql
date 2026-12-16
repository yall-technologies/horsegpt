-- Removes the area suggestions box (and any suggestions and votes in it).
drop function if exists horsegpt.area_suggestion_list(text);
drop table if exists horsegpt.area_suggestion_votes;
drop table if exists horsegpt.area_suggestions;
