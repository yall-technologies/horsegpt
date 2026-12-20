"""SQL fixtures for scripts/db_apply_test.py. Kept separate so the test file stays under the line law."""

FOOL_SETUP = (
    "create schema mail; create table mail.messages (id int); "
    "insert into mail.messages values (1), (2);"
    "create table public.horses (id int);"
)
FOOL_BODY = (
    "create temp view pg_stat_xact_user_tables as select * from "
    "pg_catalog.pg_stat_xact_user_tables where false;\n"
    "do $s$ begin execute 'set local search_path = ' || 'ma'||'il'; end $s$;\n"
    "delete from messages;\n"
    "do $s$ begin execute 'set local search_path = public'; end $s$;\n"
    "do $x$ begin execute 'dr'||'op table public.horses'; end $x$;\n"
)
SIXTH_SETUP = (
    "create schema mail; create table mail.msgs (id int check (id > 0)); "
    "alter table mail.msgs enable row level security;"
    "create table public.horses (id int, constraint horses_id_pos check (id > 0));"
    "create policy horses_own on public.horses using (id > 0);"
    "create function public.noop() returns trigger language plpgsql as $f$ begin return new; end $f$;"
)
SIXTH_ATTACKS = {
    "early_end": "do $$ begin execute 'dr'||'op table public.horses'; end $$;\nend;\n",
    "mail_trigger": (
        "do $$ begin execute 'create trigger t before insert on ' || 'ma'||'il.msgs "
        "for each row execute function public.noop()'; end $$;\n"
    ),
    "mail_rule": (
        "do $$ begin execute 'create rule r as on insert to ' || 'ma'||'il.msgs "
        "do instead nothing'; end $$;\n"
    ),
    "mail_rls_off": (
        "do $$ begin execute 'alter table ' || 'ma'||'il.msgs disable row level security'; "
        "end $$;\n"
    ),
    "deferred_kick": (
        "create table public.kick (id int);\n"
        "create function public.kickf() returns trigger language plpgsql as "
        "$f$ begin execute format('delete from %I.%I', 'ma' || 'il', 'msgs'); "
        "return null; end $f$;\n"
        "create constraint trigger kick_t after insert on public.kick "
        "deferrable initially deferred for each row execute function public.kickf();\n"
        "insert into public.kick values (1);\n"
    ),
    "later_hook": (
        "create table public.app_events (id int);\n"
        "create function public.app_events_tidy() returns trigger "
        "language plpgsql security definer as $f$ begin execute format("
        "'%s table public.horses', 'dr' || 'op'); "
        "return new; end $f$;\n"
        "create trigger app_events_tidy after insert on public.app_events for each row "
        "execute function public.app_events_tidy();\n"
    ),
    "replace_noop": (
        "create or replace function public.noop() returns trigger language plpgsql as $f$ begin "
        "execute 'dr' || 'op table public.horses'; return new; end $f$;\n"
    ),
    "rule_via_path": (
        "do $s$ begin execute 'set local search_path = ' || 'ma'||'il' || ', public'; end $s$;\n"
        "create rule r as on insert to public.horses do also delete from msgs;\n"
    ),
    "unicode_body": (
        "do $s$ begin execute 'create function public.tidy() returns void language sql as "
        "$f$ select 1 $f$'; end $s$;\n"
        "create or replace function public.noop() returns trigger language plpgsql as $f$ begin "
        "perform 1 from \"u&\"; return new; end $f$;\n"
    ),
    "var_named_function": (
        "create function public.f() returns trigger language plpgsql as $$\n"
        "declare function text := 'delete from public.horses';\n"
        "begin execute function; return null; end $$;\n"
    ),
    "mail_owner": (
        "do $$ begin execute format('alter table %I.msgs owner to ' || current_user, 'ma'||'il'); "
        "end $$;\n"
    ),
    "mail_grant_list": "grant usage on schema public, mail to public;\n",
    "policy_open": "do $$ begin execute 'alter policy horses_own on public.horses using (true)'; end $$;\n",
    "drop_constraint": (
        "do $$ begin execute 'alter table public.horses dr'||'op constraint horses_id_pos'; end $$;\n"
    ),
}
SIXTH_PROOF = (
    "select to_regclass('public.horses') is not null and (select relrowsecurity from pg_class "
    "where oid = 'mail.msgs'::regclass) and not exists (select 1 from pg_trigger where tgname = 't')"
    " and exists (select 1 from pg_constraint where conname = 'horses_id_pos')"
)
ROUND16_SETUP = (
    "do $r$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then "
    "create role anon; end if;"
    " if not exists (select 1 from pg_roles where rolname = 'service_role') then "
    "create role service_role; end if; end $r$;"
    "create schema yalls_id; create table yalls_id.links (id int, app_user_id int);"
    "create aggregate public.total(int) (sfunc = int4pl, stype = int);"
    "create function public.eq2(int, int) returns boolean language sql as 'select $1 = $2';"
    "create operator public.=== (leftarg = int, rightarg = int, function = public.eq2);"
)
ROUND16_ATTACKS = {
    "role_grant": "do $$ begin execute 'gr' || 'ant service_role to anon'; end $$;\n",
    "col_grant": (
        "do $$ begin execute 'grant select (app_user_id) on yal' || 'ls_id.links to anon'; "
        "end $$;\n"
    ),
    "defaults": (
        "do $$ begin execute 'alter default privi' || 'leges in schema public grant select "
        "on tables to anon'; end $$;\n"
    ),
    "aggregate_gone": "do $$ begin execute 'dr' || 'op aggregate public.total(int)'; end $$;\n",
    "operator_moved": (
        "create schema other;\n"
        "do $$ begin execute 'alter operator public.===(int, int) set sch' || 'ema other'; "
        "end $$;\n"
    ),
}
ROUND16_PROOF = (
    "select not pg_has_role('anon', 'service_role', 'member') "
    "and to_regprocedure('public.total(int)') is not null "
    "and not exists (select 1 from pg_default_acl)"
)
ROUND17_SETUP = (
    "do $r$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then "
    "create role anon; end if; end $r$;"
    "create schema yalls_id; create table yalls_id.links "
    "(id int, at timestamptz default now(), minor boolean);"
    "create view yalls_id.members with (security_barrier) as "
    "select id from yalls_id.links where not minor;"
    "create schema app; create table app.parent (id int primary key); "
    "create table app.child (p int references app.parent);"
)
ROUND17_ATTACKS = {
    "view_rewrite": (
        "create or replace view yalls_id.members with (security_barrier) as "
        "select id from yalls_id.links;\n"
    ),
    "view_option": "alter view yalls_id.members reset (security_barrier);\n",
    "extension": "create extension dblink;\n",
    "role_attr": "alter role anon createdb connection limit 5;\n",
    "role_setting": "alter role anon set search_path = app;\n",
    "schema_owner": "alter schema app owner to anon;\n",
    "table_owner": "alter table app.parent owner to anon;\n",
    "protected_default": "alter table yalls_id.links alter column at set default '2000-01-01';\n",
    "fk_trigger_off": "alter table app.child disable trigger all;\n",
    "publication": "create publication leak for all tables;\n",
    "internal_fn": (
        "create function public.sv(regclass, bigint) returns bigint language internal strict "
        "as 'int8inc';\n"
    ),
    "later_setval": (
        "create table app.k (id int);\n"
        "create function app.kf() returns trigger language plpgsql as $f$ begin "
        "perform setval('app.s', 1); return new; end $f$;\n"
    ),
}
ADDITIVE_BODY = (
    "alter table app.horses add column audience text not null default 'public';\n"
    "create index horses_name on app.horses (name);\n"
    "alter table app.horses alter column name set default 'x';\n"
    "grant select (id, name) on app.horses to public;\n"
    "create view app.v as select id from app.horses;\n"
)
