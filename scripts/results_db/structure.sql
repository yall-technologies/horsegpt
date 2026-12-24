-- One line per schema: how many tables, views and functions it has, and a fingerprint of its whole structure
-- (columns, indexes, constraints, function bodies, access rules and grants). Reads the catalog only, no row of data.
set search_path = pg_catalog;
with s as (
  select oid, nspname from pg_namespace
  where nspname !~ '^pg' and nspname not in ('information_schema', 'auth', 'storage', 'realtime', 'vault',
    'extensions', 'cron', 'supabase_migrations', 'graphql', 'graphql_public', 'net')),
t as (select c.*, s.nspname from pg_class c join s on s.oid = c.relnamespace),
parts as (
  select nspname, 'rel:' || relname || ':' || relkind::text || ':' || relrowsecurity::text || ':'
      || coalesce(array_to_string(array(select x::text from unnest(relacl) x order by 1), ','), '') || ':'
      || case when relkind in ('v', 'm') then md5(pg_get_viewdef(oid)) else '' end as p
    from t where relkind in ('r', 'v', 'm', 'p', 'S')
  union all
  select t.nspname, 'col:' || t.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':'
      || a.attnotnull::text || ':' || coalesce(pg_get_expr(d.adbin, d.adrelid), '')
    from pg_attribute a join t on t.oid = a.attrelid and t.relkind in ('r', 'p')
    left join pg_attrdef d on d.adrelid = t.oid and d.adnum = a.attnum
    where a.attnum > 0 and not a.attisdropped
  union all
  select t.nspname, 'idx:' || pg_get_indexdef(i.indexrelid) from pg_index i join t on t.oid = i.indrelid
  union all
  select t.nspname, 'con:' || t.relname || ':' || pg_get_constraintdef(k.oid)
    from pg_constraint k join t on t.oid = k.conrelid
  union all
  select s.nspname, 'fn:' || f.oid::regprocedure::text || ':' || md5(f.prosrc) || ':' || f.prosecdef::text || ':'
      || coalesce(array_to_string(f.proconfig, ','), '') || ':'
      || coalesce(array_to_string(array(select x::text from unnest(f.proacl) x order by 1), ','), '')
    from pg_proc f join s on s.oid = f.pronamespace
    where f.prokind in ('f', 'p') and not exists (select 1 from pg_depend e where e.objid = f.oid and e.deptype = 'e')
  union all
  select t.nspname, 'pol:' || t.relname || ':' || y.polname || ':' || y.polcmd::text || ':'
      || coalesce(pg_get_expr(y.polqual, y.polrelid), '') || ':'
      || coalesce(pg_get_expr(y.polwithcheck, y.polrelid), '')
    from pg_policy y join t on t.oid = y.polrelid)
select json_object_agg(nspname, json_build_object('tables', tables, 'functions', functions, 'fingerprint', fp)
  order by nspname)
from (select nspname, count(*) filter (where p like 'rel:%') as tables, count(*) filter (where p like 'fn:%') as functions,
        md5(string_agg(p, chr(10) order by p collate "C")) as fp
      from parts group by nspname) by_schema;
