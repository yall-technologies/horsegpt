#!/bin/zsh
# Load WPRA official past-season standings (wpra.com static archive) into barrel_db.wpra_world_standings,
# then rerun 20261216n refresh + verify. usage: load_past.sh 2024 [2025]
set -e
PG=~/roping_load/pg.sh
R=~/dev/barn-real/repo/web/supabase/registry
B=~/equine_load/backups
TS=$(date -u +%Y%m%dT%H%MZ)
cd ~/equine_load/wpra_penny/lockin
$PG -c "\copy (select * from barrel_db.wpra_world_standings) to '$B/wpra_world_standings_pre_past_$TS.csv' csv header"
$PG -c "\copy (select * from horsegpt_read.leaderboards where board in ('wpra_barrels','barrel_horses')) to '$B/leaderboards_wpra_horses_pre_past_$TS.csv' csv header"
echo "backups $TS ok"
for Y in "$@"; do
  URL="https://wpra.com/archive/archived.wpra.com/archives_all/standings-group-season_group=Pro_Rodeo_World&season=$Y&standing=${Y}_Pro_Rodeo_World_Standings.html"
  sed -e "s|@Y@|$Y|g" -e "s|@URL@|$URL|g" -e "s|@AT@|$(date -u +'%Y-%m-%d %H:%MZ')|g" load_one.sql.tpl > load_$Y.sql
  $PG -f load_$Y.sql
done
( echo "set statement_timeout = '20min';"; cat $R/20261216n_refresh_wpra_and_horses.sql ) | $PG
$PG -f verify_past.sql
echo DONE
