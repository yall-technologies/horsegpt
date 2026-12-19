-- Add-only (Dec 19 2026): raw.equipe_team_members - links each rider start inside an Equipe team start to its team
-- (team classes list one start per team with the riders nested). Riders are also added to raw.equipe_starts.
-- Built by scripts/loaders/equipe/load.py. Undo: UNDO_20261219_raw_equipe_team_members.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/equipe/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.equipe_team_members (
  team_start_id bigint not null, start_id bigint not null, meeting_id int not null, team_name text,
  team_no int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (team_start_id, start_id));
