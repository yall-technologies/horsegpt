-- Removes public goals. Members keep their own goals (including copies); only the public sharing and the credit columns go.
drop function if exists horsegpt.goal_copy(uuid);
drop function if exists horsegpt.public_goal_list(text);
drop function if exists horsegpt.goal_set_public(uuid, boolean, text);
drop index if exists horsegpt.goals_public_idx;
alter table horsegpt.goals drop column if exists copied_from_name;
alter table horsegpt.goals drop column if exists copied_from;
alter table horsegpt.goals drop column if exists about;
alter table horsegpt.goals drop column if exists is_public;
