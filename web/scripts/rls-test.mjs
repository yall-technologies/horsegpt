// Row-level security and sign-up gate tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key.
// Usage: DATABASE_URL=postgres://... [APPLY_MIGRATIONS=1] node scripts/rls-test.mjs
// The harness, migration step and test parts live in scripts/rls-test/; parts run in order in this one process.
import { finish } from "./rls-test/harness.mjs";
import { applyMigrations } from "./rls-test/migrate.mjs";

if (process.env.APPLY_MIGRATIONS === "1") await applyMigrations();

await import("./rls-test/part-1.mjs");
await import("./rls-test/part-2.mjs");

await finish();
