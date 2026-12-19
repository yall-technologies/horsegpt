// Security laws: fixed in code, never an admin switch. Each names the file or check that enforces it.
export const INVARIANTS = {
  rls_everywhere: "Every horsegpt table has row level security forced on (tests/db, scripts/gate.sh)",
  ssrf_block: "Custom AI addresses must be https and never reach private, loopback or cloud-metadata addresses (core/net)",
  keys_write_only: "AI account keys are stored encrypted and never sent back to a browser; only has_key and last4",
  line_law: "No code file over 300 lines (eslint max-lines, scripts/line_law.py)",
  app_doors: "Apps use each other only through index.ts / server.ts (dependency-cruiser, scripts/client_door.py)",
  no_weakening: "No switched-off lint rules, silenced type errors or skipped tests (gate weakening scan)",
  two_gates: "Every capability is checked in server.ts and in row security; hiding a button is never the lock (core/access)",
  view_as_read_only: "Support view-as is read-only, time-limited, written to audit_log, and masks lockbox, minor and payment fields",
  partner_isolation: "Partner Studio apps never read member data or other apps' data without a scoped grant the member gave at install",
  no_betting: "No real-money bets on races, ever (BET-1)",
} as const;
