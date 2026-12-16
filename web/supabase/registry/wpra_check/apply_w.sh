#!/bin/zsh
# Lock-in: refresh_summaries() keeps WPRA official board. Backup taken 20261216T0859Z (~/equine_load/backups/*pre_lockin*).
set -e
PG=~/roping_load/pg.sh
R=~/dev/barn-real/repo/web/supabase/registry
cd ~/equine_load/wpra_penny/lockin
date -u
$PG -f $R/20261216w_refresh_summaries_wpra_lockin.sql
echo "function replaced"
$PG -c "select count(*) from pg_proc where proname='refresh_summaries' and prosrc like '%wpra_world_standings%'"
date -u
( echo "set statement_timeout = '20min';"; echo "select horsegpt_read.refresh_summaries();" ) | $PG
echo "refresh ran"
date -u
$PG -f ~/equine_load/wpra_penny/verify_n.sql
$PG -c "select board, count(*), min(season), max(season) from horsegpt_read.leaderboards group by 1 order by 1"
echo DONE
