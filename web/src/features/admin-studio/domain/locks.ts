// Locked build files and non-negotiable rules. Display only. The hooks and gate enforce them.
export const LOCKED_PATHS = [
  ".cursor/hooks.json",
  "scripts/gate.sh",
  "scripts/hooks/",
  "scripts/starter/",
  "scripts/no_md.py",
  "scripts/line_law.py",
  "web/scripts/magic-numbers.mjs",
  ".blueprint/playbooks/lock.yaml",
] as const;

export const BUILD_RULES = [
  { id: "one-gate", rule: "scripts/gate.sh is the only checker. Red means the work is not done." },
  { id: "policy-rows", rule: "Switches live in feature_flags. Rule modes and limits live in system_settings. No second policy store." },
  { id: "no-md", rule: "No markdown files in the git repo. Indexes and catalogs are typed files." },
  { id: "locked-checkers", rule: "Workers cannot edit hooks, gate.sh, guard scripts, or lock.yaml." },
  { id: "fail-closed", rule: "A missing setting, missing hook, or crashed check fails the work. It does not pass." },
  { id: "no-weaken", rule: "Do not skip checks, raise ceilings, exclude files, or add noqa to make a check pass." },
  { id: "proof-outside", rule: "The builder cannot mark its own work verified. Proof stays open until an inspector grades it." },
  { id: "git-and-ci", rule: "Commit and push run the gate. The default branch requires the gate check." },
  { id: "any-worker", rule: "Cursor hooks bind Cursor. Git hooks and CI bind every other AI, worker, and human." },
] as const;

export function isGuardSwitch(key: string): boolean {
  return key.startsWith("guard_");
}
