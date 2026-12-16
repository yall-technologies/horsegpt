#!/bin/zsh
# Copy decided member results from HorseGPT APP into yalls-backend equine_db.results; refresh coverage only if something changed.
# Usage: sync.sh [--refresh]   (log: sync.log)
cd ~/equine_load/member_sync || exit 1
export PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH  # launchd has a bare PATH (op lives in /opt/homebrew/bin)
exec >> sync.log 2>&1
echo "=== sync $(date -u +%FT%TZ)"
source ~/equine_load/db_secret.sh || exit 1
export PGSSLMODE=require
BIN=/opt/homebrew/opt/postgresql@17/bin
APP="host=aws-0-us-east-2.pooler.supabase.com port=5432 dbname=postgres user=postgres.lbzgwhyuvgtrixmhymtu"
BE="host=aws-1-us-west-2.pooler.supabase.com port=5432 dbname=postgres user=postgres.wrzrymnfrtfskgvzbkwh"
db_pw app || exit 1
$BIN/psql "$APP" -At -v ON_ERROR_STOP=1 -c "select coalesce(json_agg(json_build_object('id',id,'discipline_id',discipline_id,'event_name',event_name,'event_date',event_date,'location',location,'class_name',class_name,'place',place,'horse_name',horse_name,'rider_name',rider_name,'extra_person',extra_person,'score_text',score_text,'money',money,'source_url',source_url,'source_note',source_note,'trust_level',trust_level,'status',status,'reviewed_at',reviewed_at)),'[]') from horsegpt.sport_result_uploads where status <> 'pending' or reviewed_at is not null" > rows.json || { echo READ_FAILED; exit 1; }
echo "READ $(python3 -I -c 'import json;print(len(json.load(open("rows.json"))))') decided rows"
python3 -I -c 'import json;d=open("rows.json").read().strip();json.loads(d);assert "$J$" not in d;open("call.sql","w").write("select horsegpt_read.sync_member_results($J$"+d+"$J$::jsonb);\n")' || { echo BAD_JSON; exit 1; }
db_pw backend || exit 1
CH=$($BIN/psql "$BE" -At -v ON_ERROR_STOP=1 -f call.sql) || { echo SYNC_FAILED; exit 1; }
echo "CHANGED $CH"
if [ "$CH" != "0" ] || [ "$1" = "--refresh" ]; then
  $BIN/psql "$BE" -At -v ON_ERROR_STOP=1 -c "set statement_timeout=0" -c "select horsegpt_read.refresh_results_coverage()" > /dev/null || { echo REFRESH_FAILED; exit 1; }
  echo "REFRESHED $(date -u +%FT%TZ)"
fi
$BIN/psql "$BE" -At -c "select discipline_id||' rows_direct='||rows_direct from horsegpt_read.results_coverage where discipline_id in ('vaulting','racing_arabian','racing_other','mounted_shooting','working_equitation') order by 1"
$BIN/psql "$BE" -At -c "select 'MEMBER_ROWS '||status||' '||count(*) from equine_db.results where source_row_key like 'member:%' group by status"
