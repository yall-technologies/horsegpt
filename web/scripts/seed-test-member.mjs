// Makes (or tops up) the seeded test member for the per-flow click-through tests. Playwright also runs this
// before every test run (tests/e2e/global-setup.ts). Test databases only.
//   TEST_DATABASE_URL=... NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... node scripts/seed-test-member.mjs
import { SEED_MEMBER, seedTestMember } from "../tests/fixtures/seed.ts";

const out = await seedTestMember();
console.log(`test member ready: ${SEED_MEMBER.email} (user ${out.userId}, horse ${out.horseId})`);
