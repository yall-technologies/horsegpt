-- Undo for 20261219_raw_equipe_team_members.sql: drops only the table that load made (the rider rows it added to
-- raw.equipe_starts are listed in it: delete from raw.equipe_starts where start_id in (select start_id from it) first).
drop table raw.equipe_team_members;
