// Security laws: fixed in code, never an admin switch. Each names the file or check that enforces it.
export const INVARIANTS = {
  rls_everywhere: "Every horsegpt table has row level security forced on (tests/db, scripts/gate.sh)",
  ssrf_block: "Custom AI endpoints must be https and never reach private, loopback or cloud-metadata addresses (features/byok-keys)",
  keys_write_only: "Member API keys are stored encrypted and never sent back to a browser; only has_key and last4 (features/byok-keys)",
  line_law: "No code file over 300 lines (eslint max-lines, scripts/line_law.py)",
  app_doors: "Apps use each other only through index.ts / server.ts (dependency-cruiser, scripts/client_door.py)",
  no_weakening: "No eslint-disable, ts-ignore or skipped tests (gate weakening scan)",
  no_betting: "No real-money bets on races, ever (BET-1)",
} as const;
