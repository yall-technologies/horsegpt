"""Text scan of scripts/db_apply.py (refuse_destructive).
Every refused pattern, and safe SQL passes. No database needed."""
import sys
import unittest
from pathlib import Path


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
        self.refused(
            'create function public.tidy() returns void language sql as $f$ '
            'delete from U&"\\006dail".messages $f$;',
            "U&",
        )
        self.refused("select cron.schedule('j', '*/5 * * * *', 'tr'||'uncate t');", "scheduled job")
        self.refused("select * from mail.messages;", "protected schema")
        self.refused('select * from "mail"."x";', "protected schema")
        self.refused("select * from fleet_ops.t;", "protected schema")
        self.refused("select * from yalls_id.ids;", "protected schema")
        self.refused("select * from MAIL.x;", "protected schema")

    def test_refuses_psql_meta_commands(self) -> None:
        for cmd in ("\\!ls", "  \\c other", "\\i x.sql", "\\copy t from 'f'"):
            self.refused(f"select 1;\n{cmd}\n", "meta-command")

    def test_function_bodies_and_hidden_statements_are_scanned(self) -> None:
        self.refused("create function f() returns void as $$ begin drop index i; end $$ language plpgsql;", "DROP")
        self.refused("select '--'; drop table x;", "DROP")

    def test_quoted_comment_marks_cannot_hide_a_statement(self) -> None:
        for text in ("select $x$--$x$; drop table t;", "select $$/*$$; drop table t; select $$*/$$;",
                     'select 1 as "a--"; drop table t;'):
            self.refused(text, "DROP")
        self.refused("select E'\\'--'; drop table t;", "E'...' string")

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
                     "/* /* */ -- */ drop table public.x;", "grant service_role to anon;",
                     "revoke authenticated from anon;",
                     "alter table public.t set schema other;", "alter type t alter attribute a type bigint;",
                     "do $$ begin execute 'dr' || 'op table x'; end $$;",
                     "do $$ begin execute format('select %s', 1); end $$;",
                     "do 'begin perform 1; end';", "alter schema app owner to anon;",
                     "select pg_catalog.setval('horsegpt.prompts_id_seq', 1, false);",
                     "select setval(('yalls' || '_id.s')::regclass, 9);",
                     "select pg_terminate_backend(1);", "copy horsegpt.accounts to '/tmp/x';",
                     "copy (select 1) to program 'id';",
                     "create function public.sv(regclass, bigint) returns bigint "
                     "language internal strict as 'setval_oid';",
                     "do $$ declare function text := 'select 1'; begin execute function; end $$;",
                     "do $$ declare procedure text := 'select 1'; begin execute procedure ; end $$;",
                     "do $$ begin execute 'select 1'; end $$;",
                     ("create function public.f() returns int language sql as 'select 1';\nselect public.f();\n"
                      "create or replace function public.f() returns int language sql as 'select 2';"),
                     "create function public.g() returns int language sql as 'select 1';\n"
                     "create or replace function g() returns int language sql as 'select 2';",
                     "create function public.f() returns bigint language sql as "
                     "E'select nex\\164val(''public.s''::regclass)';"):
            with self.assertRaises(self.mod.Refused, msg=text):
                self.mod.refuse_destructive("f.sql", text)

    def test_protected_schemas_by_search_path_set_schema_or_spaces(self) -> None:
        for text in ("set search_path = mail, public;", "select * from yalls_id . ids;"):
            self.refused(text, "protected schema")
        self.refused("alter table x set schema fleet_ops;", "SET SCHEMA")

    def test_role_switches_are_refused_but_a_role_column_write_passes(self) -> None:
        for text in ("set role postgres;", "set local role anon;", "SET SESSION ROLE x;", "set role = 'postgres';",
                     "set role to postgres;", "select 1; set role = x;", "do $$ begin set role x; end $$;",
                     "create function f() returns void language plpgsql as $$ begin set role = 'x'; end $$;",
                     "update t set x = 1; set role = 'a';"):
            with self.assertRaises(self.mod.Refused, msg=text):
                self.mod.refuse_destructive("x.sql", text)
        for text in ("update horsegpt.dm_members set role = 'owner' where id = 1;",
                     "update horsegpt.dm_members m set role = 'owner';",
                     "update dm_members as m set role='owner' where true;",
                     "create function f(p int) returns void language plpgsql as $$ begin "
                     "update horsegpt.dm_members set role = 'member' where id = p; end $$;"):
            self.mod.refuse_destructive("x.sql", text)

    def test_comments_inside_function_bodies_pass(self) -> None:
        self.mod.refuse_destructive("f.sql", "create function f() returns void language plpgsql as $$\nbegin\n"
                                    "  -- drop table t (old note)\n  null;\nend $$;\n")

    def test_comments_and_safe_statements_pass(self) -> None:
        self.mod.refuse_destructive(
            "f.sql",
            "-- drop table x\n/* truncate t;\n mail.x \\copy */\nselect 1;\n"
            "alter table t alter column c drop default;\n"
            "alter table t alter column c drop not null;\n"
            "create table public.email_log (id int);\nselect date_trunc('day', now());\n",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
