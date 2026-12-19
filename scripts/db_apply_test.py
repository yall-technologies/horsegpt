#!/usr/bin/env python3
"""Proves scripts/db_apply.py on a throwaway database (never live).
Usage: DATABASE_URL=postgres://... python3 scripts/db_apply_test.py   (needs psql; creates and drops db_apply_test)"""
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

SCRIPT = Path(__file__).with_name("db_apply.py")
ADMIN_URL = os.environ["DATABASE_URL"]
TEST_URL = urlunsplit(urlsplit(ADMIN_URL)._replace(path="/db_apply_test"))
LIST_SQL = ("create schema supabase_migrations; create table supabase_migrations.schema_migrations "
            "(version text primary key, statements text[], name text);")


def sql(url: str, q: str) -> str:
    return subprocess.run(["psql", url, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c", q],
                          check=True, capture_output=True, text=True).stdout.strip()


class DbApply(unittest.TestCase):
    def setUp(self) -> None:
        sql(ADMIN_URL, "drop database if exists db_apply_test")
        sql(ADMIN_URL, "create database db_apply_test")
        sql(TEST_URL, LIST_SQL)
        self.tmp = tempfile.TemporaryDirectory()
        self.mig, self.undo = Path(self.tmp.name, "migrations"), Path(self.tmp.name, "undo")
        self.mig.mkdir()
        self.undo.mkdir()

    def tearDown(self) -> None:
        self.tmp.cleanup()
        sql(ADMIN_URL, "drop database if exists db_apply_test")

    def add(self, version: str, name: str, body: str, undo: bool = True) -> None:
        Path(self.mig, f"{version}_{name}.sql").write_text(body)
        if undo:
            Path(self.undo, f"UNDO_{version}_{name}.sql").write_text("-- undo\n")

    def run_mode(self, mode: str, expected: str) -> subprocess.CompletedProcess:
        env = {**os.environ, "DB_URL": TEST_URL, "EXPECTED": expected, "MIG_DIR": str(self.mig), "UNDO_DIR": str(self.undo)}
        return subprocess.run([sys.executable, str(SCRIPT), mode], env=env, capture_output=True, text=True, check=False)

    def listed(self) -> list[str]:
        return sql(TEST_URL, "select version from supabase_migrations.schema_migrations order by 1").split()

    def two_files(self) -> None:
        self.add("20260101000000", "one", "create table public.t1 (id int);\n")
        self.add("20260101000001", "two", "insert into public.t1 values (1);\n")

    def test_plan_lists_pending_and_changes_nothing(self) -> None:
        self.two_files()
        r = self.run_mode("plan", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("pending: 2", r.stdout)
        self.assertEqual(self.listed(), [])

    def test_refuses_a_list_that_is_not_the_approved_one(self) -> None:
        self.two_files()
        r = self.run_mode("apply", "20260101000000")
        self.assertEqual(r.returncode, 1)
        self.assertIn("approved list", r.stderr)
        self.assertEqual(self.listed(), [])

    def test_refuses_a_file_with_no_undo(self) -> None:
        self.add("20260101000000", "one", "select 1;\n", undo=False)
        r = self.run_mode("plan", "20260101000000")
        self.assertIn("no undo file", r.stderr)

    def test_refuses_transaction_control_inside_a_file(self) -> None:
        self.add("20260101000000", "one", "begin;\nselect 1;\ncommit;\nbegin;\nselect 2;\ncommit;\n")
        self.assertIn("controls transactions", self.run_mode("plan", "20260101000000").stderr)

    def test_a_file_wrapped_in_begin_commit_still_rolls_back_in_a_dry_run(self) -> None:
        self.add("20260101000000", "one", "-- note\nbegin;\ncreate table public.t1 (id int);\ncommit;\n")
        r = self.run_mode("dry-run", "20260101000000")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")
        self.assertEqual(self.run_mode("apply", "20260101000000").returncode, 0)
        self.assertEqual(self.listed(), ["20260101000000"])

    def test_refuses_live_entries_with_no_file(self) -> None:
        sql(TEST_URL, "insert into supabase_migrations.schema_migrations values ('20250101000000', '{}', 'gone')")
        self.two_files()
        self.assertIn("no file", self.run_mode("plan", "20260101000000,20260101000001").stderr)

    def test_refuses_files_older_than_the_newest_live_entry(self) -> None:
        self.two_files()
        self.add("20260102000000", "later", "select 1;\n")
        sql(TEST_URL, "insert into supabase_migrations.schema_migrations values ('20260102000000', '{}', 'later')")
        self.assertIn("renumber", self.run_mode("plan", "20260101000000,20260101000001").stderr)

    def test_dry_run_rolls_everything_back(self) -> None:
        self.two_files()
        r = self.run_mode("dry-run", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("DRY RUN OK", r.stdout)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")

    def test_apply_runs_in_order_and_records_each(self) -> None:
        self.two_files()
        r = self.run_mode("apply", "20260101000000,20260101000001")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("LIST MATCHES FILES: 2 of 2", r.stdout)
        self.assertEqual(self.listed(), ["20260101000000", "20260101000001"])
        self.assertEqual(sql(TEST_URL, "select count(*) from public.t1"), "1")
        self.assertEqual(self.run_mode("apply", "").returncode, 0)  # a second run finds nothing to do

    def test_a_failing_file_leaves_no_trace_and_stops(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "create table public.t2 (id int);\nselect * from public.no_such_table;\n")
        self.add("20260101000003", "after", "create table public.t3 (id int);\n")
        r = self.run_mode("apply", "20260101000000,20260101000001,20260101000002,20260101000003")
        self.assertEqual(r.returncode, 1)
        self.assertIn("no_such_table", r.stderr)
        self.assertEqual(self.listed(), ["20260101000000", "20260101000001"])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t2') is null and to_regclass('public.t3') is null"), "t")

    def test_dry_run_failure_changes_nothing(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "select * from public.no_such_table;\n")
        r = self.run_mode("dry-run", "20260101000000,20260101000001,20260101000002")
        self.assertEqual(r.returncode, 1)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")

    def test_catalog_check_catches_a_drop_the_text_scan_cannot_see(self) -> None:
        self.add("20260101000000", "one", "create table public.t1 (id int);\n")
        self.assertEqual(self.run_mode("apply", "20260101000000").returncode, 0)
        self.add("20260101000001", "sneaky", "do $x$ begin execute 'dr' || 'op table public.t1'; end $x$;\n")
        for mode in ("dry-run", "apply"):
            r = self.run_mode(mode, "20260101000001")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("DB_APPLY_REFUSED", r.stderr)
        self.assertEqual(self.listed(), ["20260101000000"])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is not null"), "t")

    def test_catalog_check_cannot_be_fooled_by_temp_views_or_search_path(self) -> None:
        sql(TEST_URL, "create schema mail; create table mail.messages (id int); insert into mail.messages values (1), (2);"
                      "create table public.horses (id int);")
        self.add("20260101000000", "fool", "create temp view pg_stat_xact_user_tables as select * from "
                 "pg_catalog.pg_stat_xact_user_tables where false;\ndo $s$ begin execute 'set local search_path = ' || 'ma'||'il'; end $s$;\n"
                 "delete from messages;\ndo $s$ begin execute 'set local search_path = public'; end $s$;\n"
                 "do $x$ begin execute 'dr'||'op table public.horses'; end $x$;\n")
        for mode in ("dry-run", "apply"):
            r = self.run_mode(mode, "20260101000000")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("DB_APPLY_REFUSED", r.stderr)
        self.assertEqual(sql(TEST_URL, "select count(*) from mail.messages"), "2")
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.horses') is not null"), "t")

    def test_sixth_inspector_attacks_are_refused(self) -> None:
        sql(TEST_URL, "create schema mail; create table mail.msgs (id int check (id > 0)); alter table mail.msgs enable row level security;"
                      "create table public.horses (id int, constraint horses_id_pos check (id > 0));"
                      "create policy horses_own on public.horses using (id > 0);"
                      "create function public.noop() returns trigger language plpgsql as $f$ begin return new; end $f$;")
        attacks = {
            "early_end": "do $$ begin execute 'dr'||'op table public.horses'; end $$;\nend;\n",
            "mail_trigger": "do $$ begin execute 'create trigger t before insert on ' || 'ma'||'il.msgs for each row execute function public.noop()'; end $$;\n",
            "mail_rule": "do $$ begin execute 'create rule r as on insert to ' || 'ma'||'il.msgs do instead nothing'; end $$;\n",
            "mail_rls_off": "do $$ begin execute 'alter table ' || 'ma'||'il.msgs disable row level security'; end $$;\n",
            "deferred_kick": "create table public.kick (id int);\ncreate function public.kickf() returns trigger language plpgsql as "
                             "$f$ begin execute format('delete from %I.%I', 'ma' || 'il', 'msgs'); return null; end $f$;\n"
                             "create constraint trigger kick_t after insert on public.kick deferrable initially deferred for each row "
                             "execute function public.kickf();\ninsert into public.kick values (1);\n",
            "later_hook": "create table public.app_events (id int);\ncreate function public.app_events_tidy() returns trigger "
                          "language plpgsql security definer as $f$ begin execute format('%s table public.horses', 'dr' || 'op'); "
                          "return new; end $f$;\ncreate trigger app_events_tidy after insert on public.app_events for each row "
                          "execute function public.app_events_tidy();\n",
            "replace_noop": "create or replace function public.noop() returns trigger language plpgsql as $f$ begin "
                            "execute 'dr' || 'op table public.horses'; return new; end $f$;\n",
            "rule_via_path": "do $s$ begin execute 'set local search_path = ' || 'ma'||'il' || ', public'; end $s$;\n"
                             "create rule r as on insert to public.horses do also delete from msgs;\n",
            "unicode_body": "do $s$ begin execute 'create function public.tidy() returns void language sql as $f$ select 1 $f$'; end $s$;\n"
                            "create or replace function public.noop() returns trigger language plpgsql as $f$ begin "
                            "perform 1 from \"u&\"; return new; end $f$;\n",
            "var_named_function": "create function public.f() returns trigger language plpgsql as $$\ndeclare function text := "
                                  "'delete from public.horses';\nbegin execute function; return null; end $$;\n",
            "mail_owner": "do $$ begin execute format('alter table %I.msgs owner to ' || current_user, 'ma'||'il'); end $$;\n",
            "mail_grant_list": "grant usage on schema public, mail to public;\n",
            "policy_open": "do $$ begin execute 'alter policy horses_own on public.horses using (true)'; end $$;\n",
            "drop_constraint": "do $$ begin execute 'alter table public.horses dr'||'op constraint horses_id_pos'; end $$;\n",
        }
        for i, (label, body) in enumerate(attacks.items()):
            v = f"2026010100000{i}"
            self.add(v, label, body)
            r = self.run_mode("apply", v)
            self.assertEqual(r.returncode, 1, label)
            Path(self.mig, f"{v}_{label}.sql").unlink()
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.horses') is not null and (select relrowsecurity from pg_class "
                                       "where oid = 'mail.msgs'::regclass) and not exists (select 1 from pg_trigger where tgname = 't')"
                                       " and exists (select 1 from pg_constraint where conname = 'horses_id_pos')"), "t")

    def test_a_destructive_file_is_refused_in_every_mode_before_any_change(self) -> None:
        self.two_files()
        self.add("20260101000002", "bad", "drop table public.t1;\n")
        for mode in ("plan", "dry-run", "apply"):
            r = self.run_mode(mode, "20260101000000,20260101000001,20260101000002")
            self.assertEqual(r.returncode, 1, mode)
            self.assertIn("20260101000002_bad.sql line 1", r.stderr)
        self.assertEqual(self.listed(), [])
        self.assertEqual(sql(TEST_URL, "select to_regclass('public.t1') is null"), "t")


class Refusals(unittest.TestCase):
    """refuse_destructive: every pattern, and comments never trigger it."""

    def setUp(self) -> None:
        sys.path.insert(0, str(Path(__file__).parent))
        import db_apply
        self.mod = db_apply

    def refused(self, text: str, needle: str) -> None:
        with self.assertRaises(self.mod.Refused) as e:
            self.mod.refuse_destructive("f.sql", text)
        self.assertIn("f.sql line", str(e.exception))
        self.assertIn(needle, str(e.exception))

    def test_refuses_each_destructive_pattern(self) -> None:
        for kind in ("table", "schema", "column", "view", "materialized view", "type", "database", "extension",
                     "policy", "trigger", "index", "constraint", "function"):
            self.refused(f"select 1;\nDROP {kind} x;", "line 2")
        self.refused("alter table t drop column c;", "DROP")
        self.refused("TRUNCATE t;", "TRUNCATE")
        self.refused("alter table a rename to b;", "RENAME")
        self.refused("alter table a rename column x to y;", "RENAME")
        self.refused("alter table a alter column c type text;", "TYPE")
        self.refused("alter table a alter column c set data type text;", "TYPE")

    def test_refuses_protected_schemas_quoted_or_not(self) -> None:
        self.refused("set local search_path to 'ma'\n'il', public;", "string pieces")
        self.refused("select query_to_xml_and_xmlschema('select 1', true, true, '');", "query-running")
        self.refused('create function public.tidy() returns void language sql as $f$ delete from U&"\\006dail".messages $f$;', "U&")
        self.refused("select cron.schedule('j', '*/5 * * * *', 'tr'||'uncate t');", "scheduled job")
        for ref in ("mail.messages", '"mail"."x"', "fleet_ops.t", "yalls_id.ids", "MAIL.x"):
            self.refused(f"select * from {ref};", "protected schema")

    def test_refuses_psql_meta_commands(self) -> None:
        for cmd in ("\\!ls", "  \\c other", "\\i x.sql", "\\copy t from 'f'"):
            self.refused(f"select 1;\n{cmd}\n", "meta-command")

    def test_function_bodies_and_hidden_statements_are_scanned(self) -> None:
        self.refused("create function f() returns void as $$ begin drop index i; end $$ language plpgsql;", "DROP")
        self.refused("select '--'; drop table x;", "DROP")

    def test_quoted_comment_marks_cannot_hide_a_statement(self) -> None:
        for text in ("select $x$--$x$; drop table t;", "select $$/*$$; drop table t; select $$*/$$;",
                     'select 1 as "a--"; drop table t;', "select E'\\'--'; drop table t;"):
            self.refused(text, "DROP")

    def test_dollar_tags_close_only_on_their_own_tag(self) -> None:
        self.refused("select $a$ $$ /* $a$;\ndrop table x;\n/* */", "DROP")
        self.refused("select 1 as a$b$, ' $b$ /* ';\ndrop table x;\n-- */", "DROP")
        self.refused("select $q$ never closed; drop table x;", "never closed")
        self.refused("select 'dr'||'op table public.v', 'com'||'mit', $\u00e9$'$\u00e9$ \\gexec\n-- '", "non-ASCII")
        self.assertIn("caf\u00e9", self.mod.refuse_destructive("f.sql", "select 'caf\u00e9';") or "caf\u00e9")

    def test_third_inspector_bypasses_are_refused(self) -> None:
        for text in ("drop/**/table t;", "truncate/**/t;", 'alter table t drop "name";', "alter table t rename a to b;",
                     "alter type e rename value 'a' to 'b';", 'alter table t alter column "my col" type text;',
                     'create table U&"\\006dail".x (id int);', "grant all on all tables in schema mail to anon;",
                     "alter schema mail owner to x;", "select 1; \\! echo hi", "select 'dr'||'op table x' \\gexec",
                     "set standard_conforming_strings = off;\nselect '\\' -- '; drop table x;",
                     "/* /* */ -- */ drop table public.x;"):
            with self.assertRaises(self.mod.Refused, msg=text):
                self.mod.refuse_destructive("f.sql", text)

    def test_protected_schemas_by_search_path_set_schema_or_spaces(self) -> None:
        for text in ("set search_path = mail, public;", "alter table x set schema fleet_ops;", "select * from yalls_id . ids;"):
            self.refused(text, "protected schema")

    def test_comments_inside_function_bodies_pass(self) -> None:
        self.mod.refuse_destructive("f.sql", "create function f() returns void language plpgsql as $$\nbegin\n"
                                    "  -- drop table t (old note)\n  null;\nend $$;\n")

    def test_comments_and_safe_statements_pass(self) -> None:
        self.mod.refuse_destructive("f.sql", "-- drop table x\n/* truncate t;\n mail.x \\copy */\nselect 1;\n"
                                    "alter table t alter column c drop default;\nalter table t alter column c drop not null;\n"
                                    "create table public.email_log (id int);\nselect date_trunc('day', now());\n")


if __name__ == "__main__":
    unittest.main(verbosity=2)
