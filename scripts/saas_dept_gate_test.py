#!/usr/bin/env python3
"""Unit tests for the dynamic YAML-driven SaaS Department Audit Gate.

Proves:
  (a) scripts/playbook/saas_departments.yaml loads all 20 dynamic enterprise departments cleanly.
  (b) Adding a synthetic Department #21 rule to a temp YAML automatically triggers
      a violation with zero Python code changes.
  (c) Clean files pass with exit code 0.
  (d) All 6 baseline SAAS-GATE-A..F checks remain enforced with full parity.
"""

from __future__ import annotations

import importlib.util
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from types import ModuleType

import yaml

ROOT = Path(__file__).resolve().parents[1]


def _load_gate_module() -> ModuleType:
    gate_path = ROOT / "scripts" / "saas_dept_gate.py"
    spec = importlib.util.spec_from_file_location("saas_dept_gate", gate_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load {gate_path}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


gate = _load_gate_module()


class TestDynamicSaasDeptGate(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = Path(tempfile.mkdtemp(prefix="saas_dept_gate_test_"))
        self.registry_src = ROOT / "scripts" / "playbook" / "saas_departments.yaml"
        (self.tmp / "scripts" / "playbook").mkdir(parents=True, exist_ok=True)
        shutil.copy2(self.registry_src, self.tmp / "scripts" / "playbook" / "saas_departments.yaml")

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def _write_file(self, rel: str, content: str) -> str:
        target = self.tmp / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        return rel

    def test_loads_all_20_departments_cleanly(self) -> None:
        departments = gate.load_registry(self.registry_src)
        self.assertEqual(len(departments), 20)
        ids = [d.dept_id for d in departments]
        self.assertEqual(len(set(ids)), 20)
        names = {d.name for d in departments}
        expected_new = {
            "Hardware, Edge & IoT Reliability",
            "App Store & 3rd-Party Ecosystem Risk",
            "Marketplace Escrow, Fraud & Dispute Ops",
            "Domain Data Rights, Provenance & Licensing",
            "Continuous Customer Telemetry & Feedback Loop",
        }
        self.assertTrue(expected_new.issubset(names))
        for dept in departments:
            self.assertTrue(len(dept.benchmark_companies) >= 1, f"{dept.dept_id} missing benchmarks")
            self.assertTrue(len(dept.rules) >= 1, f"{dept.dept_id} missing rules")

    def test_synthetic_dept_21_triggers_without_python_edits(self) -> None:
        raw = yaml.safe_load(self.registry_src.read_text(encoding="utf-8"))
        raw["departments"].append(
            {
                "id": "DEPT-21",
                "name": "Equine Biosecurity & Quarantine Telemetry",
                "benchmark_companies": ["USEF", "FEI", "Apple"],
                "rules": [
                    {
                        "id": "SAAS-DEPT21-01",
                        "severity": "error",
                        "path_glob": "web/src/features/biosecurity/**/*.ts",
                        "regex_forbidden": r"\bbypassQuarantineLock\s*\(",
                        "rationale": "Never bypass quarantine lock in biosecurity workflows.",
                    }
                ],
            }
        )
        custom_yaml = self.tmp / "scripts" / "custom_21_depts.yaml"
        custom_yaml.write_text(yaml.safe_dump(raw, sort_keys=False), encoding="utf-8")

        loaded = gate.load_registry(custom_yaml)
        self.assertEqual(len(loaded), 21)

        bad_file = self._write_file(
            "web/src/features/biosecurity/checkIn.ts",
            "export function admitHorse(id: string) { return bypassQuarantineLock(id); }\n",
        )
        exit_code = gate.main(["--root", str(self.tmp), "--registry", str(custom_yaml), "--files", bad_file])
        self.assertEqual(exit_code, 1)

        violations = gate.check_file(self.tmp, bad_file, loaded)
        self.assertEqual([v.rule_id for v in violations], ["SAAS-DEPT21-01"])

    def test_clean_files_pass_with_exit_code_zero(self) -> None:
        clean_service = self._write_file(
            "web/src/features/barn/service.ts",
            "export function greetMember(handle: string): string { return `Hello ${handle}`; }\n",
        )
        clean_pay = self._write_file(
            "web/src/features/wallet/payout.ts",
            "export async function createPayout(idempotencyKey: string) { return idempotencyKey; }\n",
        )
        clean_page = self._write_file(
            "web/app/barn/page.tsx",
            "export default function Page() { return <MiniAppFrame title='Barn' />; }\n",
        )
        exit_code = gate.main(
            ["--root", str(self.tmp), "--files", clean_service, clean_pay, clean_page]
        )
        self.assertEqual(exit_code, 0)

    def test_baseline_six_rules_remain_enforced(self) -> None:
        departments = gate.load_registry(self.registry_src)

        f_a = self._write_file("web/src/a.ts", "console.log(user.ssn);\n")
        self.assertIn("SAAS-GATE-A", {v.rule_id for v in gate.check_file(self.tmp, f_a, departments)})

        f_b = self._write_file("web/src/b.tsx", "export const X = () => <div>{'Coming soon'}</div>;\n")
        self.assertIn("SAAS-GATE-B", {v.rule_id for v in gate.check_file(self.tmp, f_b, departments)})

        f_c = self._write_file("web/src/pay/charge.ts", "export async function chargeCard(cents: number) {}\n")
        self.assertIn("SAAS-GATE-C", {v.rule_id for v in gate.check_file(self.tmp, f_c, departments)})

        f_d = self._write_file("web/app/showday/page.tsx", "export default function P() { return <main />; }\n")
        self.assertIn("SAAS-GATE-D", {v.rule_id for v in gate.check_file(self.tmp, f_d, departments)})

        f_e = self._write_file("web/src/chat/run.ts", "import { generateText } from '@ai-sdk/openai';\n")
        self.assertIn("SAAS-GATE-E", {v.rule_id for v in gate.check_file(self.tmp, f_e, departments)})

        f_f = self._write_file(
            "web/src/youth/card.ts",
            "export function show(isMinor: boolean, fullName: string) { return isMinor ? fullName : fullName; }\n",
        )
        self.assertIn("SAAS-GATE-F", {v.rule_id for v in gate.check_file(self.tmp, f_f, departments)})


if __name__ == "__main__":
    unittest.main()
