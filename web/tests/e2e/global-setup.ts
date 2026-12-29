// Runs once before the click-through tests: makes (or tops up) the seeded test member that the
// per-flow tests in tests/e2e/flows sign in as. See tests/fixtures/seed.ts.
// Also the linked parent + teen and the close-account member for parent-close.spec.ts (tests/fixtures/seed-parent.ts).
import { seedTestMember } from "../fixtures/seed";
import { seedParentAndTeen } from "../fixtures/seed-parent";
import { sql } from "./helpers";

export default async function globalSetup() {
  await seedTestMember();
  await seedParentAndTeen();
  // Migrations leave Barn closed. Click tests open it the same way Admin does in Settings.
  await sql("update horsegpt.feature_flags set enabled = true where key = 'app_barn_manager'");
}
