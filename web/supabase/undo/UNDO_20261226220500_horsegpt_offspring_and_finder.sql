-- Undo of 20261226220500_horsegpt_offspring_and_finder.sql. Take the screens back first: they read this. What a keeper hid or showed goes with it. Posts, horses and their ties stay.
drop table if exists horsegpt.offspring_choices;
drop function if exists horsegpt.stallion_finder(text, text, text, text, bigint, text, int, boolean, text, int);
drop function if exists horsegpt.offspring_events(uuid);
drop function if exists horsegpt.offspring_deadlines(uuid);
drop function if exists horsegpt.offspring_wall(uuid, timestamptz, int, boolean);
drop function if exists horsegpt.offspring_choose(uuid, uuid, uuid, text);
drop function if exists horsegpt.offspring_list(uuid);
drop function if exists horsegpt.offspring_of(uuid);
drop function if exists horsegpt.offspring_keeper(uuid);
delete from core.graph_pathways where source_table in ('offspring_choices');
delete from core.node_sources where home_table in ('offspring_choices');
