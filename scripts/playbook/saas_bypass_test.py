#!/usr/bin/env python3
"""The ways past the gate that an outside inspection found in pull request 87, repeated so they stay closed."""

import hashlib
import json
import sys
import unittest
from unittest import mock

import saas_checks as sc
import saas_look
import saas_loosen
import saas_signoff
from saas_test_base import BEFORE, INSPECTOR, ME, REG, SHOWN, Harness, look

GUARD, PLAIN = "web/tests/unit/api-guard.test.mjs", "web/tests/unit/plain.test.mjs"
TEST = "test('a', () => {\n  assert.equal(1, 1);\n  assert.ok(x);\n});\n"
CODE_STEP = "Run the gate: code checks"
BACKUP_JOB = "26d7a050046c117cc392a61232898c9c350c43532b8073f5d1bddbee93fa045b"  # db-backup.yml, its backup job


class Looks(Harness):
    def saying(self, line: str) -> str:
        """The problems when one check's look says this."""
        rest = [line if c["id"] == "SAAS-014" else look(c) for c in BEFORE]
        self.commit(SHOWN, "\n".join(rest))
        return " ".join(self.found(self.answers()))

    def test_admitting_it_was_not_checked(self) -> None:
        for said in ("not checked, nobody looked at this one", "broken, I saw it fail and left it",
                     "partly | where: /x | saw: half of the pages open as they should",
                     "unchecked | where: /x | saw: nothing was opened for this one",
                     "holds | where: /x | saw: not checked, nobody looked at this one",
                     "holds | where: /x | saw: I did not open it but it should be fine",
                     "holds | where: /x | saw: it is broken and I left it like that",
                     "holds | where: /x | saw: had no time for it, assumed all is fine",
                     "open | where: /x | saw: not checked, nobody looked at this one | no worse: only a label is new",
                     "open | where: /x | saw: no outside security test has been done yet",
                     "open | where: /x | saw: no outside security test has been done yet | no worse: ok"):
            self.assertIn("SAAS-014", self.saying(f"SAAS-014: {said}"), said)

    def test_an_unfinished_item_may_stay_open_but_a_step_may_not(self) -> None:
        said = "open | where: /x | saw: no outside security test has been done | no worse: only a label changes here"
        self.assertEqual(self.saying(f"SAAS-014: {said}"), "")
        self.assertTrue(saas_look.is_open("SAAS-014", SHOWN, {SHOWN}))
        rest = [f"STEP-12: {said}" if c["id"] == "STEP-12" else look(c) for c in BEFORE]
        self.commit(SHOWN, "\n".join(rest))
        self.assertIn("the look says open", " ".join(self.found(self.answers())))

    def test_a_look_at_nowhere(self) -> None:
        for where in ("everywhere", "no/such/file.ts", "https://example.com"):
            said = self.saying(f"SAAS-014: holds | where: {where} | saw: it opens in one second")
            self.assertIn("is not a page address", said)
        self.assertEqual(self.saying("SAAS-014: holds | where: /horses | saw: it opens in one second"), "")

    def test_saying_two_things_about_one_check(self) -> None:
        twice = "SAAS-014: holds | where: /x | saw: it opens in one second\nSAAS-014: broken"
        self.assertIn("twice", self.saying(twice))


class SignOff(Harness):
    def with_steps(self, steps: dict) -> str:
        record = {**self.record(self.answers()), "steps": steps}
        return " ".join(saas_signoff.signoff_problems(record, "main"))

    def test_no_verdict_and_no_yes(self) -> None:
        for steps in ({}, {"NP-4": {"status": "missing"}, "NP-5": {"status": "missing"}}):
            found = self.with_steps(steps)
            self.assertIn("no inspector's verdict", found)
            self.assertIn("no yes from Kinnon", found)
        self.assertEqual(self.with_steps(self.steps()), "")

    def test_a_verdict_that_is_not_one(self) -> None:
        self.assertIn("STEP-13", self.with_steps(self.steps(verdict="NOT VERIFIED")))
        for by in (ME, "", "the inspector"):
            steps = self.steps()
            steps["NP-4"]["evidence"][0]["by"] = by
            self.assertIn("isn't the builder", self.with_steps(steps))

    def test_a_typed_yes(self) -> None:
        self.assertIn("STEP-15", self.with_steps(self.steps(ref="Kinnon said yes")))

    def test_verdict_and_yes_go_stale_when_code_changes(self) -> None:
        self.commit("a.txt", "3")
        found = self.with_steps(self.steps())
        self.assertIn("run the inspector again", found)
        self.assertIn("Kinnon's yes: code changed", found)

    def test_a_step_left_missing_before_the_merge(self) -> None:
        found = " ".join(saas_signoff.merge_problems("no-such-branch", ["scripts/gate.sh"], "main"))
        for step in ("NP-1", "NP-4", "NP-5"):
            self.assertIn(step, found)


class Cuts(Harness):
    def change(self, path: str, new: str) -> dict:
        self.git("checkout", "-q", "main")
        self.commit(path, TEST)
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        self.made_on = self.sha = self.commit(path, new)
        return saas_loosen.test_cuts({path}, REG, "main")

    def test_any_edit_to_an_existing_test(self) -> None:
        edits = ("test('a', () => assert.ok(true));\n", TEST.replace("ok(x)", "ok(true)"),
                 TEST + TEST, "return;\n" + TEST,
                 TEST.replace("  assert.ok", "  if (process.env.CI) return;\n  assert.ok"),
                 TEST + "for (const k of Object.keys(assert)) assert[k] = () => {};\n")
        for n, new in enumerate(edits):
            for path in (f"web/tests/unit/a{n}.test.mjs", f"web/tests/e2e/a{n}.spec.ts", f"scripts/a{n}_test.py"):
                self.assertIn("was edited", self.change(path, new)[path])
        self.change(GUARD, TEST + TEST)
        self.assertIn("must sign for it by name", " ".join(self.found(self.answers())))

    def test_a_new_test_file_is_free(self) -> None:
        self.commit(PLAIN, TEST)
        self.assertEqual(saas_loosen.test_cuts({PLAIN}, REG, "main"), {})

    def test_a_file_in_a_folder_the_scans_skip(self) -> None:
        new = {"web/tests/node_modules/x/index.js", "web/app/.next/a.ts", "web/app/eslint/a.ts",
               "scripts/__pycache__/a.pyc"}
        self.assertEqual(saas_loosen.settings(new | {"web/app/horses/page.tsx"}, REG), new)

    def test_a_signed_cut_counts_only_for_that_file(self) -> None:
        self.change(PLAIN, "")
        record = {**self.record(self.answers()), "steps": self.steps(signs=(PLAIN,))}
        self.assertEqual(saas_signoff.signed(record, "main"), {PLAIN})
        record["saas_people"]["built_by"] = INSPECTOR
        self.assertEqual(saas_signoff.signed(record, "main"), set())

    def test_changing_the_commands_github_runs(self) -> None:
        path = "web/package.json"
        self.git("checkout", "-q", "main")
        self.commit(path, '{"scripts": {"test": "node --test"}, "dependencies": {}}')
        self.git("checkout", "-q", "work")
        self.git("merge", "-q", "main", "-m", "x")
        self.commit(path, '{"scripts": {"test": "node --test"}, "dependencies": {"a": "1"}}')
        self.assertEqual(saas_loosen.package_changes({path}, "main"), set())
        self.commit(path, '{"scripts": {"test": "true"}, "dependencies": {}}')
        self.assertEqual(saas_loosen.package_changes({path}, "main"), {path})

    def test_a_new_settings_file_that_overrules_the_guarded_one(self) -> None:
        new = {".gitleaks.toml", "web/eslint.config.js", ".ruff.toml", "scripts/loads/ruff.toml", "web/next.config.js",
               "web/.npmrc", "web/app/.eslintrc.json", "web/tsconfig.build.json", "scripts/json.py",
               "scripts/yaml/__init__.py", "package.json", "web/package-lock.json"}
        fine = {"web/app/page.tsx", "scripts/load_horses.py", "web/.env.example", "web/src/core/config.ts"}
        found = saas_loosen.settings(new | fine, REG) | saas_loosen.package_changes(new | fine, "main")
        self.assertEqual(found, new)
        mixed = sc.rule_problem({"web/app/page.tsx", ".gitleaks.toml"}, REG, {".gitleaks.toml"})
        self.assertIn("own pull request", mixed)

    def test_check_settings_with_other_work(self) -> None:
        for path in (".gitleaksignore", "web/eslint/exemptions.mjs", "web/.dependency-cruiser.cjs", "ruff.toml",
                     "web/playwright.mock.config.ts", "web/scripts/rls-test/part-1.mjs", "web/next.config.ts"):
            self.assertTrue(path.startswith(tuple(REG["rule_files"])), path)


class RuleRows(Harness):
    def flagged(self, sql: str) -> bool:
        path = "web/supabase/migrations/20270101000000_x.sql"
        self.commit(path, sql)
        return path in saas_loosen.rule_rows({path}, "main")

    def test_a_database_change_that_loosens_a_check_for_later(self) -> None:
        for sql in ("update horsegpt.feature_flags set enabled = false where key like 'guard%';",
                    "update horsegpt.system_settings set value = '1' where key ~ 'days';",
                    'delete /* old */ from "horsegpt"."feature_flags";',
                    "select '--'; update horsegpt.feature_flags set enabled = false;",
                    "insert into horsegpt.feature_flags values (1) on conflict (key) do update set enabled = 'f';",
                    "select horsegpt.admin_set_setting('rule_no_md', 'off');",
                    "create trigger t before insert on horsegpt.system_settings execute function f();",
                    "create or replace function horsegpt.starter_switch_on(p_key text) returns boolean as $$ $$;"):
            self.assertTrue(self.flagged(sql), sql)
        self.assertIn("must sign for it by name", " ".join(self.found(self.answers())))

    def test_ordinary_database_work_is_not_flagged(self) -> None:
        for sql in ("create table horsegpt.a (id uuid primary key, rule_id uuid); -- see feature_flags",
                    "insert into horsegpt.system_settings (key) values ('quiet_hours_start') on conflict do nothing;",
                    "create trigger guard_listing before insert on horsegpt.listings execute function g();"):
            self.assertFalse(self.flagged(sql), sql)


class Registry(Harness):
    def edited(self, **change: str) -> dict:
        return saas_loosen.registry_cuts(REG, {**REG, "checks": [{**c, **change} for c in REG["checks"]]})

    def test_calling_everything_proven(self) -> None:
        self.assertEqual(len(self.edited(state="proven")), len(REG["checks"]))

    def test_turning_every_check_into_after(self) -> None:
        self.assertEqual(len(self.edited(enforced="after")), len(BEFORE))
        self.assertEqual(self.edited(), {})

    def test_pointing_a_check_at_nothing(self) -> None:
        self.assertEqual(set(self.edited(covers=["no/such/folder/"])), {c["id"] for c in REG["checks"]})

    def test_shrinking_the_lists(self) -> None:
        cuts = saas_loosen.registry_cuts(REG, {**REG, "rule_files": [], "proof_jobs": {}})
        self.assertIn("rule_files", cuts)
        self.assertIn("proof_jobs.gate", cuts)


class Jobs(Harness):
    def test_the_database_pipeline_must_see_the_gate_green(self) -> None:
        a = self.answers()
        a["SAAS-001"]["proof"] = "this job"
        step = {"name": CODE_STEP, "conclusion": "failure"}
        real, run = self.get, {"id": 9, "event": "pull_request", "head_branch": "work"}

        def get(url: str) -> dict:
            if "/workflows/gate.yml/" in url:
                return {"workflow_runs": [run]}
            return {"jobs": [{"name": "gate", "steps": [step]}]} if url.endswith("/9/jobs") else real(url)

        self.get = get
        with mock.patch.dict("os.environ", {"GITHUB_JOB": "plan"}):
            self.assertIn("is not green on this commit", self.found(a)[0])
            step["conclusion"] = "success"
            self.assertEqual(self.found(a), [])

    def test_a_database_change_can_be_answered_before_it_runs(self) -> None:
        """The pipeline asks for every answer before its own dry run, so no answer may need that dry run's job."""
        from common import ROOT, load_yaml
        registry = load_yaml(ROOT / "scripts/playbook/saas_departments.yaml")
        needs = {c["id"] for c in registry["checks"] if c["enforced"] in sc.BY_JOB
                 and "db-apply.yml" in (sc.kind_of(c, registry).get("jobs") or {}).values()}
        self.assertEqual(needs, set())

    def test_nothing_is_kept_on_live_without_a_backup_and_a_dry_run(self) -> None:
        from common import ROOT, load_yaml
        jobs = load_yaml(ROOT / ".github/workflows/db-apply.yml")["jobs"]
        self.assertEqual(jobs["backup"], {"needs": "plan", "uses": "./.github/workflows/db-backup.yml",
                                          "permissions": {"contents": "read", "id-token": "write"},
                                          "secrets": "inherit"})
        self.assertEqual({k: v for k, v in jobs["apply"].items() if k != "steps"},
                         {"name": "dry run, apply, record", "needs": ["plan", "backup"], "environment": "db-live",
                          "runs-on": "ubuntu-latest"})
        env = {"DB_URL": "${{ secrets.SUPABASE_DB_URL }}"}
        self.assertEqual(jobs["apply"]["steps"][-2:], [
            {"name": "Dry run (rolled back)", "env": env, "run": "python3 scripts/db_apply.py dry-run"},
            {"name": "Apply in order and record", "if": "${{ !inputs.dry_run_only }}", "env": env,
             "run": "python3 scripts/db_apply.py apply"}])
        for step in jobs["plan"]["steps"] + jobs["apply"]["steps"][:-2]:
            self.assertNotIn("continue-on-error", step)

    def test_a_backup_that_does_not_restore_stops_the_pipeline(self) -> None:
        """The backup job as it was when its restore check was last read. Change it only with a new reading."""
        from common import ROOT, load_yaml
        job = load_yaml(ROOT / ".github/workflows/db-backup.yml")["jobs"]["backup"]
        self.assertEqual(hashlib.sha256(json.dumps(job, sort_keys=True).encode()).hexdigest(), BACKUP_JOB)

    def test_the_step_the_pipeline_reads_is_in_the_gate(self) -> None:
        from common import ROOT  # the real repository, not the test one
        self.assertIn(f'- name: "{CODE_STEP}"\n', (ROOT / ".github/workflows/gate.yml").read_text())

    def test_a_database_change_can_not_switch_a_check_off(self) -> None:
        from common import ROOT, load_yaml
        steps = load_yaml(ROOT / ".github/workflows/gate.yml")["jobs"]["gate"]["steps"]
        applied = [i for i, s in enumerate(steps) if "migrations/*.sql" in s.get("run", "")]
        self.assertIn("$RUNNER_TEMP\"/base/web/supabase/migrations", steps[applied[0]]["run"])
        self.assertEqual(applied[1:], [len(steps) - 1])  # the branch's own come after every check
        self.assertNotIn("/5432/branch", str(steps[:-1]))

    def test_a_job_run_for_another_base_branch(self) -> None:
        a = self.answers()
        self.pulls = [{"number": 8, "base": {"ref": "main"}}, {"number": 9, "base": {"ref": "doctored"}}]
        self.assertIn("also has a pull request into doctored", self.found(a)[0])
        self.pulls, self.events = [{"number": 9, "base": {"ref": "main"}}], [{"event": "base_ref_changed"}]
        self.assertIn("was pointed at another branch", self.found(a)[0])
        self.pulls = []
        self.assertIn("no pull request into main", self.found(a)[0])


if __name__ == "__main__":
    unittest.main(argv=sys.argv[:1])
