// Which click-through files need which test setup. Each playwright config leaves out the files whose setup isn't running,
// so no test switches itself off (the gate's weakening scan forbids skipped tests).
const env = process.env;

const RULES: { files: string[]; leaveOut: boolean; why: string }[] = [
  { files: ["phone-signup.spec.ts", "private-test.spec.ts"], leaveOut: !env.MOCK_W1B, why: "need scripts/mock-w1b.mjs (MOCK_W1B)" },
  { files: ["w2d-pay.spec.ts", "w2d-vet.spec.ts"], leaveOut: !env.E2E_MOCK_SUPABASE, why: "need scripts/mock-w2d.mjs (E2E_MOCK_SUPABASE)" },
  { files: ["plans.spec.ts", "quick-log.spec.ts"], leaveOut: !env.MOCK_SUPABASE, why: "need the dev stand-in (MOCK_SUPABASE)" },
  { files: ["pay-seller-stripe.spec.ts", "pay-seller-charge.spec.ts"], leaveOut: !env.MADE_UP_STRIPE, why: "need the app pointed at a made-up Stripe (MADE_UP_STRIPE)" },
  { files: ["w2b-db.spec.ts"], leaveOut: Boolean(env.MOCK_SUPABASE), why: "need the real test database, not the stand-in" },
  { files: ["barn-views-real.spec.ts", "barn-deep-real.spec.ts"], leaveOut: !env.REAL_EMAIL, why: "real-data runs only (REAL_EMAIL)" },
  { files: ["w2c-alerts.spec.ts"], leaveOut: Boolean(env.REAL_EMAIL), why: "write straight to the local test database" },
];

/** Globs for files this run leaves out. Pass `{ phone: true }` for phone projects (laptop-only files are left out too). */
export function leftOut({ phone = false }: { phone?: boolean } = {}): string[] {
  const out = RULES.filter((r) => r.leaveOut).flatMap((r) => r.files.map((f) => `**/${f}`));
  return phone ? [...out, "**/*.laptop.spec.ts"] : out;
}
