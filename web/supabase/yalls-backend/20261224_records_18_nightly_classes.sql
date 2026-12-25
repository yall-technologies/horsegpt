-- New results bring new class names. Until those are read, a new practice run would count as a race and a new class would show no rules.
-- One job reads both again every night, before the 09:30 UTC refresh counts the races. Runs after 20261224_records_15_class_rules.sql, inside one
-- transaction. Undo: UNDO_20261224_records_18_nightly_classes.sql.
create function records.read_classes() returns jsonb language plpgsql security definer set search_path to '' as $f$
declare names integer := records.read_class_names(); rules integer := records.read_class_rules();
begin
  return jsonb_build_object('class_names', names, 'class_rules', rules);
end $f$;
comment on function records.read_classes() is 'Reads every class name and its rules again. Changes no result row; safe to run any time.';
revoke all on function records.read_classes() from public, anon, authenticated;

select cron.schedule('horsegpt-classes', '10 9 * * *', 'set statement_timeout = 0; select records.read_classes()');
