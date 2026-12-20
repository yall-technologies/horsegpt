"""Catalog queries for scripts/db_apply.py: what the database looks like before and after a change file runs."""
# Catalog check, run inside the same transaction as the change: whatever the text scan missed, nothing that
# existed before may disappear or change type, no table may be emptied or rewritten (TRUNCATE), and nothing
# in mail, fleet_ops or yalls_id may change at all, rows included. A miss raises, so the transaction rolls back.
_P = "('mail', 'fleet_ops', 'yalls_id')"
# Calls whose effect a rollback does not undo: a dry run would change live. Refused in files and in new
# function bodies.
NO_UNDO = (
    r"(?:setval|nextval|currval|lastval|pg_terminate_backend|pg_cancel_backend|pg_reload_conf|pg_rotate_logfile"
    r"|pg_switch_wal|pg_create_restore_point|pg_stat_reset\w*|pg_\w*replication_\w*|pg_logical_emit_message"
    r"|pg_promote|pg_log_backend_memory_contexts|lo_import|lo_export|pg_file_\w+|pg_read_\w*file|pg_ls_\w+)"
)  # no word edges: setval_oid holds setval
# + scheduled jobs and outgoing calls: they run outside this check
PROTECTED_ROWS = "('mail', 'fleet_ops', 'yalls_id', 'cron', 'net')"
SNAP_Q = """select k || ' ' || id || ' ' || d as line from (
  select 'schema' k, nspname::text id, nspowner::text || case when nspname in ('mail', 'fleet_ops', 'yalls_id')
    then coalesce(nspacl::text, '') else '' end d
    from pg_catalog.pg_namespace
  union all select 'role', rolname::text, pg_catalog.concat_ws(':', rolcanlogin, rolsuper, rolcreaterole,
    rolbypassrls, rolreplication, rolcreatedb, rolinherit, rolconnlimit, rolvaliduntil) from pg_catalog.pg_roles
  union all select 'rolecfg', setrole::text || '/' || setdatabase::text, coalesce(setconfig::text, '')
    from pg_catalog.pg_db_role_setting
  union all select 'db', datname::text, datdba::text || coalesce(datacl::text, '') from pg_catalog.pg_database
    where datname = pg_catalog.current_database()
  union all select 'lo', oid::text, lomowner::text || coalesce(lomacl::text, '')
    from pg_catalog.pg_largeobject_metadata
  union all select 'inh', inhrelid::pg_catalog.regclass::text || '<' || inhparent::pg_catalog.regclass::text, ''
    from pg_catalog.pg_inherits
  union all select 'rel', n.nspname || '.' || c.relname,
    pg_catalog.concat_ws(':', c.relkind, case when c.relkind = 'r' then c.relfilenode end, c.relowner,
      c.relreplident, c.reloptions,
      case when c.relkind in ('v', 'm') then pg_catalog.md5(pg_catalog.pg_get_viewdef(c.oid)) end,
      -- a view may not be rewritten
      case when n.nspname in ('mail', 'fleet_ops', 'yalls_id') then coalesce(c.relacl::text, '') end)
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relpersistence <> 't'
  union all select 'col', n.nspname || '.' || c.relname || '.' || a.attname,
    pg_catalog.format_type(a.atttypid, a.atttypmod)
    || case when n.nspname in ('mail', 'fleet_ops', 'yalls_id')
      then ':' || coalesce(a.attacl::text, '') || a.attnotnull::text  -- protected: grants, defaults too
      || coalesce(pg_catalog.md5(pg_catalog.pg_get_expr(ad.adbin, ad.adrelid)), '') else '' end
    from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    left join pg_catalog.pg_attrdef ad on ad.adrelid = a.attrelid and ad.adnum = a.attnum
    where a.attnum > 0 and not a.attisdropped and c.relpersistence <> 't'
  union all select 'fn', n.nspname || '.' || p.proname || '('
    || pg_catalog.pg_get_function_identity_arguments(p.oid) || ')',
    p.proowner::text || p.prosecdef::text || case when n.nspname in ('mail', 'fleet_ops', 'yalls_id')
      then pg_catalog.md5(coalesce(case when p.prokind in ('f', 'p')
      then pg_catalog.pg_get_functiondef(p.oid) end, p.prosrc) || coalesce(p.proacl::text, '')) else '' end
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  union all select 'member', m.roleid::pg_catalog.regrole::text || '>' || m.member::pg_catalog.regrole::text,
    m.admin_option::text || m.inherit_option::text || m.set_option::text from pg_catalog.pg_auth_members m
  union all select 'defacl', d.defaclrole::pg_catalog.regrole::text || '/' || d.defaclnamespace::text || '/'
    || d.defaclobjtype::text, coalesce(d.defaclacl::text, '') from pg_catalog.pg_default_acl d
  union all select 'obj', pg_catalog.pg_describe_object(o.k, o.oid, 0), o.k::text from (
    -- described with its schema: a move shows
    select 'pg_operator'::pg_catalog.regclass k, oid from pg_catalog.pg_operator
    union all select 'pg_cast', oid from pg_catalog.pg_cast
    union all select 'pg_collation', oid from pg_catalog.pg_collation
    union all select 'pg_conversion', oid from pg_catalog.pg_conversion
    union all select 'pg_ts_config', oid from pg_catalog.pg_ts_config
    union all select 'pg_ts_dict', oid from pg_catalog.pg_ts_dict
    union all select 'pg_ts_parser', oid from pg_catalog.pg_ts_parser
    union all select 'pg_ts_template', oid from pg_catalog.pg_ts_template
    union all select 'pg_opclass', oid from pg_catalog.pg_opclass
    union all select 'pg_opfamily', oid from pg_catalog.pg_opfamily
    union all select 'pg_am', oid from pg_catalog.pg_am
    union all select 'pg_language', oid from pg_catalog.pg_language
    union all select 'pg_publication', oid from pg_catalog.pg_publication
    union all select 'pg_publication_rel', oid from pg_catalog.pg_publication_rel
    union all select 'pg_publication_namespace', oid from pg_catalog.pg_publication_namespace
    union all select 'pg_event_trigger', oid from pg_catalog.pg_event_trigger
    union all select 'pg_extension', oid from pg_catalog.pg_extension
    union all select 'pg_foreign_server', oid from pg_catalog.pg_foreign_server
    union all select 'pg_foreign_data_wrapper', oid from pg_catalog.pg_foreign_data_wrapper
    union all select 'pg_statistic_ext', oid from pg_catalog.pg_statistic_ext
    union all select 'pg_transform', oid from pg_catalog.pg_transform
    union all select 'pg_subscription', oid from pg_catalog.pg_subscription) o
  union all select 'policy', n.nspname || '.' || c.relname || '.' || po.polname,
    pg_catalog.md5(po.polcmd::text || po.polpermissive::text || po.polroles::text
      -- an existing policy may not change
      || coalesce(pg_catalog.pg_get_expr(po.polqual, po.polrelid), '')
      || coalesce(pg_catalog.pg_get_expr(po.polwithcheck, po.polrelid), ''))
    from pg_catalog.pg_policy po join pg_catalog.pg_class c on c.oid = po.polrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  union all select 'trigger', n.nspname || '.' || c.relname || '.' || t.tgname, t.tgenabled::text
    from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  union all select 'rule', n.nspname || '.' || c.relname || '.' || r.rulename,
    r.ev_enabled::text || pg_catalog.md5(pg_catalog.pg_get_ruledef(r.oid))
    from pg_catalog.pg_rewrite r join pg_catalog.pg_class c on c.oid = r.ev_class
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where r.rulename <> '_RETURN'
  union all select 'rls', n.nspname || '.' || c.relname, c.relrowsecurity::text || c.relforcerowsecurity::text
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
  union all select 'con', n.nspname || '.' || c.conname || '@' || c.conrelid::text,
    pg_catalog.md5(pg_catalog.pg_get_constraintdef(c.oid))
    from pg_catalog.pg_constraint c join pg_catalog.pg_namespace n on n.oid = c.connamespace
  union all select 'enum', t.typname || '.' || e.enumlabel, ''
    from pg_catalog.pg_enum e join pg_catalog.pg_type t on t.oid = e.enumtypid
  union all select 'type', n.nspname || '.' || t.typname, t.typtype::text
    from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where t.typelem = 0 and t.typrelid = 0
  union all select 'dep', pg_catalog.pg_describe_object(d.classid, d.objid, d.objsubid) || ' -> '
    || pg_catalog.pg_describe_object(d.refclassid, d.refobjid, 0), ''
    from pg_catalog.pg_depend d
    where (d.refclassid = 'pg_catalog.pg_class'::pg_catalog.regclass
             and d.refobjid in (select c.oid from pg_catalog.pg_class c
             join pg_catalog.pg_namespace n on n.oid = c.relnamespace
             where n.nspname in ('mail', 'fleet_ops', 'yalls_id', 'cron', 'net')))
       or (d.refclassid = 'pg_catalog.pg_proc'::pg_catalog.regclass
             and d.refobjid in (select p.oid from pg_catalog.pg_proc p
             join pg_catalog.pg_namespace n on n.oid = p.pronamespace
             where n.nspname in ('mail', 'fleet_ops', 'yalls_id', 'cron', 'net')))
) s where id !~ '^(pg_temp|pg_toast_temp)'"""
# Every app function's body (and its SET options), to spot functions a file adds or changes. A new or changed
# body may not build SQL at run time (EXECUTE of anything but one fixed string) or reach a protected schema
# (runs later, unchecked).
BODY_Q = """select n.nspname || '.' || p.proname || '('
    || pg_catalog.pg_get_function_identity_arguments(p.oid) || ') '
    || pg_catalog.md5(p.prosrc || coalesce(pg_catalog.pg_get_function_sqlbody(p.oid), '')
    || coalesce(p.proconfig::text, '') || p.prosecdef::text || p.proowner) as line
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_(toast|temp)'"""
BODY_BAD = (
    r"\mexecute\M(?!\s*'([^']|'')*'\s*(into|using|;))|xml|ts_stat|ts_rewrite|graphql|"
    r"\mset_config\s*\(\s*(?!'(horsegpt|request)\.)"
    r"|\m(mail|fleet_ops|yalls_id|cron|dblink|net)\M|\mu&|" + NO_UNDO.replace(r"\b", r"\y")
).replace("'", "''")


def fill_query(template: str) -> str:
    """Put the catalog queries into a SQL template. The pieces are constants, not request data."""
    return template.replace("SNAP_Q_MARK", SNAP_Q).replace("BODY_Q_MARK", BODY_Q).replace(
        "PROTECTED_ROWS_MARK", PROTECTED_ROWS
    ).replace("BODY_BAD_MARK", BODY_BAD)


SNAPSHOT = fill_query(
    "set local search_path = pg_catalog, pg_temp;\n"
    "select pg_catalog.string_agg(line, E'\\n') as dbapply_snap from (SNAP_Q_MARK) s \\gset\n"
    "select coalesce(pg_catalog.string_agg(line, E'\\n'), '') as dbapply_bodies from (BODY_Q_MARK) s \\gset\n"
    "reset search_path;\n"
)
CHECK = fill_query(
    """set constraints all immediate;  -- deferred triggers run now, before the check, not at commit
set local search_path = pg_catalog, pg_temp;
select pg_catalog.set_config('dbapply.snap', :'dbapply_snap', true);
select pg_catalog.set_config('dbapply.bodies', :'dbapply_bodies', true);
do $chk$
declare v text;
begin
  select pg_catalog.string_agg(b, ', ') into v from (
    select b from pg_catalog.unnest(pg_catalog.string_to_array(
      pg_catalog.current_setting('dbapply.snap'), E'\\n')) b
    except select line from (SNAP_Q_MARK) s) gone;
  if v is not null then
    raise exception 'DB_APPLY_REFUSED: removed, renamed, emptied or retyped: %', pg_catalog.left(v, 900);
  end if;
  select pg_catalog.string_agg(schemaname || '.' || relname, ', ') into v
    from pg_catalog.pg_stat_xact_user_tables
   where schemaname in PROTECTED_ROWS_MARK and n_tup_ins + n_tup_upd + n_tup_del > 0;
  if v is not null then
    raise exception 'DB_APPLY_REFUSED: rows changed in a protected schema: %', v;
  end if;
  select pg_catalog.string_agg(pg_catalog.split_part(changed.line, ' ', 1), ', ') into v from (
    select line from (BODY_Q_MARK) s
    except select pg_catalog.unnest(pg_catalog.string_to_array(
      pg_catalog.current_setting('dbapply.bodies'), E'\\n'))) changed
   join pg_catalog.pg_proc p on changed.line operator(pg_catalog.^@)
     (p.pronamespace::pg_catalog.regnamespace::text || '.' || p.proname || '(')
   where (p.prosrc || coalesce(pg_catalog.pg_get_function_sqlbody(p.oid), '')
         || coalesce(p.proconfig::text, ''))
         operator(pg_catalog.~*) 'BODY_BAD_MARK'
      or not (select l.lanpltrusted from pg_catalog.pg_language l where l.oid = p.prolang);
      -- no new internal/C functions
  if v is not null then
    raise exception
      'DB_APPLY_REFUSED: a new or changed function builds SQL at run time or reaches a protected schema: %',
      v;
  end if;
  if exists (select line from (SNAP_Q_MARK) s
             where (pg_catalog.split_part(line, ' ', 2) ~ '^(mail|fleet_ops|yalls_id)[.]'
                or pg_catalog.split_part(line, ' ', 1)
                   in ('dep', 'member', 'defacl', 'role', 'rolecfg', 'lo')
                or line ~ (' pg_(extension|foreign_server|foreign_data_wrapper|publication\\w*|subscription|'
                'event_trigger|language|transform)$'))
             except select pg_catalog.unnest(pg_catalog.string_to_array(
               pg_catalog.current_setting('dbapply.snap'), E'\\n'))) then
    raise exception 'DB_APPLY_REFUSED: a new role, role setting, membership, default privilege, '
      'extension, foreign link, publication, event trigger, language or large object, '
      'or something added to or pointing at a protected schema';
  end if;
end $chk$;
"""
)
