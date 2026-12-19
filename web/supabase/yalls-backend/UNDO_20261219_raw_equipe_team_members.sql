-- Undo for 20261219_raw_equipe_team_members.sql: removes the team rider rows that load added to raw.equipe_starts
-- (they are exactly the start_ids listed in raw.equipe_team_members), then the table. Run after the row_filter undo,
-- whose Equipe rule reads this table.
do $$
begin
  if to_regclass('raw.equipe_team_members') is not null then
    delete from raw.equipe_starts s using raw.equipe_team_members m where s.start_id = m.start_id;
  end if;
end $$;
drop table if exists raw.equipe_team_members;
