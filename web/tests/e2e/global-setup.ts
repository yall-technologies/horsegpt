// Runs once before the click-through tests: makes (or tops up) the seeded test member that the
// per-flow tests in tests/e2e/flows sign in as. See tests/fixtures/seed.ts.
import { seedTestMember } from "../fixtures/seed";

export default async function globalSetup() {
  await seedTestMember();
}
