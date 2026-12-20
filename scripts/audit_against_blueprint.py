#!/usr/bin/env python3
"""Score HorseGPT against the 20 architectural capabilities & DB invariants in ~/Desktop/tier-0-platform."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

STUDIO_LEAK_RE = re.compile(r"""from\s+["'][^"']*\(app\)|import\s+["'][^"']*\(app\)""")


def has_any(root: Path, paths: list[str]) -> bool:
    return any((root / p).exists() for p in paths)


def migrations_text(root: Path) -> str:
    mig_dir = root / "web" / "supabase" / "migrations"
    if not mig_dir.is_dir():
        return ""
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in sorted(mig_dir.glob("*.sql")))


def check_studio_isolation(root: Path) -> tuple[bool, str]:
    studio_dir = root / "web" / "app" / "(studio)"
    if not studio_dir.is_dir():
        return False, "web/app/(studio) missing"
    leaks: list[str] = []
    for f in sorted(studio_dir.rglob("*.ts*")):
        txt = f.read_text(encoding="utf-8", errors="replace")
        if STUDIO_LEAK_RE.search(txt):
            leaks.append(str(f.relative_to(root)))
    if leaks:
        return False, f"studio imports (app): {', '.join(leaks)}"
    return True, "0 leaks from web/app/(app)"


def check_undo_parity(root: Path) -> tuple[bool, str]:
    mig_dir = root / "web" / "supabase" / "migrations"
    undo_dir = root / "web" / "supabase" / "undo"
    if not (mig_dir.is_dir() and undo_dir.is_dir()):
        return False, "migrations or undo directory missing"
    recent = [p for p in sorted(mig_dir.glob("*.sql")) if p.name[:14] >= "20261220000000"]
    missing = [p.name for p in recent if not (undo_dir / f"UNDO_{p.name}").exists()]
    if missing:
        return False, f"missing UNDO for: {', '.join(missing)}"
    return True, f"{len(recent)}/{len(recent)} recent migrations have UNDO files"


def run_audit(target_root: Path, blueprint_root: Path) -> int:
    target = target_root.resolve()
    bp = blueprint_root.resolve()
    if target == bp or target.name == "tier-0-platform":
        print("REFUSED: audit_against_blueprint.py must never self-check tier-0-platform.")
        return 2

    migs = migrations_text(target)
    mig_names = [p.name for p in sorted((target / "web" / "supabase" / "migrations").glob("*.sql"))]
    studio_ok, studio_note = check_studio_isolation(target)
    undo_ok, undo_note = check_undo_parity(target)
    hosts_path = target / "web" / "src" / "core" / "hosts.ts"
    hosts_txt = hosts_path.read_text(encoding="utf-8") if hosts_path.exists() else ""
    hosts_locked = ("/^\\/api\\//," not in hosts_txt) and ("/^\\/api\\/health" in hosts_txt)

    checks: list[tuple[str, str, bool, str]] = [
        ("CAP-01", "Isolated Product Vision Docs",
         has_any(target, ["docs/product-vision"]), "docs/product-vision"),
        ("CAP-02", "Equine Medallion ETL outside web/",
         has_any(target, ["data-pipeline/equine-etl", "equine-knowledge-engine"]),
         "data-pipeline/equine-etl"),
        ("CAP-03", "Contact Onboarding & Business Claim Engine",
         has_any(target, ["data-pipeline/contact-onboarding", "growth-onboarding"]),
         "data-pipeline/contact-onboarding"),
        ("CAP-04", "Admin Studio Isolation (zero (app) leaks)", studio_ok, studio_note),
        ("CAP-05", "Zero-Sum Double-Entry Financial Ledger",
         has_any(target, ["packages/fintech-ledger", "fintech-rails/ledger-double-entry"]),
         "packages/fintech-ledger"),
        ("CAP-06", "Tamper-Evident Audit Log Table",
         "audit_write" in migs, "horsegpt.audit_write in migrations"),
        ("CAP-07", "UUID Primary Keys Guard",
         has_any(target, ["scripts/starter/new_table_guard.py"]),
         "scripts/starter/new_table_guard.py"),
        ("CAP-08", "Mini-App Manifest & Boundary Enforcement",
         has_any(target, ["scripts/manifest_check.py", "web/.dependency-cruiser.cjs"]),
         "manifest_check.py + depcruise"),
        ("CAP-09", "Admin Host API Isolation (no wildcard /api/)",
         hosts_locked, "web/src/core/hosts.ts"),
        ("CAP-10", "Migration + Undo Parity (>=20261220)", undo_ok, undo_note),
        ("CAP-11", "Forced Row Level Security on Roadmap & Studio",
         "force row level security" in migs and "roadmap_items_admin" in migs,
         "forced RLS in migrations"),
        ("CAP-12", "Single Active Build Lock (uq_one_active_build)",
         "uq_one_active_build" in migs, "partial unique index on ACTIVE_BRANCH"),
        ("CAP-13", "5-Gate DONE_LIVE DB Trigger",
         "roadmap_items_done_live_gate" in migs, "BEFORE INSERT OR UPDATE trigger"),
        ("CAP-14", "PARKED Expansion Bloat Filter",
         "'PARKED'" in migs, "PARKED status in roadmap_items"),
        ("CAP-15", "Repo Bloat Guard & Unit Tests",
         has_any(target, ["scripts/bloat_guard.py"]) and has_any(target, ["scripts/bloat_guard_test.py"]),
         "scripts/bloat_guard.py + test"),
        ("CAP-16", "Three-Way Match (main = live = migrations)",
         has_any(target, ["scripts/three_way_match.py"]), "scripts/three_way_match.py"),
        ("CAP-17", "Secret Scanning (gitleaks workflow)",
         has_any(target, [".github/workflows/backend-ci.yml"]), ".github/workflows/backend-ci.yml"),
        ("CAP-18", "DB Contract & Mock Schema Verification",
         has_any(target, ["web/scripts/contract-check.mjs", "web/scripts/mock-schema-gen.mjs"]),
         "contract-check + mock-schema-gen"),
        ("CAP-19", "AI Cluster & Model Pool Routing",
         has_any(target, ["web/src/features/chat-ai"]) and "ai_accounts" in migs,
         "chat-ai + ai_accounts"),
        ("CAP-20", "Enterprise Billing & Plans as Data",
         has_any(target, ["web/src/features/plans-billing"])
         and any("plan_ai_limits" in n for n in mig_names),
         "plans-billing + plans migration"),
    ]

    bp_note = f"reference={bp}" if bp.exists() else f"reference={bp} (not mounted; embedded 20-cap spec)"
    print(f"Blueprint Audit: target={target.name} | {bp_note}")
    score = 0
    for cap_id, name, ok, detail in checks:
        if ok:
            score += 1
        mark = "PASS" if ok else "MISS"
        print(f"  [{mark}] {cap_id} {name} -- {detail}")
    print(f"BLUEPRINT SCORE: {score}/{len(checks)}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Audit HorseGPT against the 20-capability Tier-0 blueprint.")
    parser.add_argument("--target", default=".", help="Target repo root (refuses tier-0-platform)")
    default_bp = str(Path.home() / "Desktop" / "tier-0-platform")
    parser.add_argument("--blueprint", default=default_bp, help="Reference blueprint path")
    args = parser.parse_args(argv)
    return run_audit(Path(args.target), Path(args.blueprint))


if __name__ == "__main__":
    sys.exit(main())
