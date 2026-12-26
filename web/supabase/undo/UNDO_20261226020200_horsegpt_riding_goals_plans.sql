-- Undoes 20261226020200. Goals and plans stay; their kind, who they are for, check-ins and earned badge days are lost.
drop function if exists horsegpt.plan_copy(uuid, uuid);
drop function if exists horsegpt.public_plan_list(text);
drop function if exists horsegpt.ride_badge_board();
drop function if exists horsegpt._ride_measures(uuid);
drop table if exists horsegpt.ride_awards;
drop table if exists horsegpt.plan_checkins;
delete from core.node_sources where home_table in ('ride_awards', 'plan_checkins');
alter table horsegpt.training_plans drop column if exists subject, drop column if exists is_public, drop column if exists about, drop column if exists copied_from;
alter table horsegpt.rider_goals drop column if exists owner_app, drop column if exists subject, drop column if exists goal_type;
alter table horsegpt.goals drop column if exists owner_app, drop column if exists subject, drop column if exists goal_type, drop column if exists done_at;
