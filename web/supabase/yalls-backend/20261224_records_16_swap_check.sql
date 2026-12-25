-- A load whose columns are swapped is stopped before it is saved. Results have come in with the horse in the rider's column, the member number as the
-- time and the whole line as the name; the checks that run after a load only reported it. pipeline.stop_swapped() runs inside the load's own
-- transaction (scripts/loads/pipeline/run_due.py): when it finds a swap it raises an error, nothing is saved, and the alert says which column.
-- Two tests per column, both on the new rows only: too many values look like something else (quality_rules.swap_pattern), or more of the names are
-- known to us as the other kind than as their own (quality_rules.swap_kind). The limits are in pipeline.settings.
-- Runs after 20261224_records_15_class_rules.sql, in one transaction. Undo: UNDO_20261224_records_16_swap_check.sql.
alter table pipeline.quality_rules add column swap_pattern text, add column swap_kind text check (swap_kind in ('rider', 'horse'));
comment on column pipeline.quality_rules.swap_pattern is 'What a value looks like when it belongs in another column. Too many of these stop the load.';
comment on column pipeline.quality_rules.swap_kind is 'Whose names stand here. When more of them are known as the other kind, the load stops.';

update pipeline.quality_rules set swap_kind = 'rider', swap_pattern = '(\$|\d\.\d{2,3}\M|^\s*[\d.,]+\s*$)' where source_slug is null and field = 'rider_name';
update pipeline.quality_rules set swap_kind = 'horse', swap_pattern = '(\$|\d\.\d{2,3}\M|^\s*[\d.,]+\s*$)' where source_slug is null and field = 'horse_name';
update pipeline.quality_rules set swap_pattern = '^\d{4,}' where source_slug is null and field = 'time_sec';
insert into pipeline.quality_rules (source_slug, field, min_fill_pct, note, swap_pattern) values (null, 'place', 0, 'a place, never a time, pay or a name', '(\$|\d\.\d{2,3}\M|[[:alpha:]]{3,} [[:alpha:]]{3,})');
insert into pipeline.settings (key, value, note) values
  ('swap_max_pct', 20, 'a load stops when more than this percent of a column looks like it belongs in another'),
  ('swap_min_rows', 20, 'fewer values than this prove nothing, so the load goes on');

create function pipeline.stop_swapped(p_slug text, p_tables text[], p_since timestamptz) returns integer language plpgsql set search_path to '' as $f$
declare t text; r record; n bigint; bad bigint; own bigint; other bigint; done integer := 0;
  most numeric := (select value from pipeline.settings where key = 'swap_max_pct'); least bigint := (select value from pipeline.settings where key = 'swap_min_rows');
begin
  foreach t in array p_tables loop
    if to_regclass(t) is null or not exists (select 1 from pg_catalog.pg_attribute where attrelid = to_regclass(t) and attname = 'pulled_at' and not attisdropped) then continue; end if;
    for r in select distinct on (q.field) q.field, q.swap_pattern, q.swap_kind from pipeline.quality_rules q
        join pg_catalog.pg_attribute a on a.attrelid = to_regclass(t) and a.attname = q.field and not a.attisdropped
        where q.source_slug = p_slug or q.source_slug is null order by q.field, q.source_slug nulls last loop
      done := done + 1;
      if r.swap_pattern is not null then
        execute format('select count(*), count(*) filter (where %1$I::text ~ $1) from %2$s where pulled_at >= $2 and %1$I is not null', r.field, to_regclass(t))
          into n, bad using r.swap_pattern, p_since;
        if n >= least and 100.0 * bad / n > most then
          raise exception 'load stopped, columns look swapped: % of % values in %.% do not belong there', bad, n, t, r.field; end if;
      end if;
      if r.swap_kind is not null then
        execute format('with k as (select distinct records.barrel_key(%1$I::text) k from %2$s where pulled_at >= $1 and %1$I is not null),
            f as (select exists (select 1 from barrel_db.riders x where x.rider_key = k.k) rider, exists (select 1 from barrel_db.horses x where x.horse_key = k.k) horse from k where k.k is not null)
          select count(*) filter (where rider and not horse), count(*) filter (where horse and not rider) from f', r.field, to_regclass(t)) into own, other using p_since;
        if r.swap_kind = 'horse' then select other, own into own, other; end if;
        if other >= least and other > own then
          raise exception 'load stopped, columns look swapped: % names in %.% are known to us as a %, only % as a %', other, t, r.field,
            case r.swap_kind when 'rider' then 'horse' else 'rider' end, own, r.swap_kind; end if;
      end if;
    end loop;
  end loop;
  return done;
end $f$;
revoke all on function pipeline.stop_swapped(text, text[], timestamptz) from public, anon, authenticated;
